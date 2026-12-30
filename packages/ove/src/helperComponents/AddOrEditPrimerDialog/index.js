import React, { useEffect, useRef, useState, useMemo } from "react";
import {
  CheckboxField,
  DropdownButton,
  generateField
} from "@teselagen/ui";
import {
  filterSequenceString,
  getReverseComplementSequenceString
} from "@teselagen/sequence-utils";

import AddOrEditAnnotationDialog from "../AddOrEditAnnotationDialog";
import { convertRangeTo0Based } from "@teselagen/range-utils";
import classNames from "classnames";
import "./style.css";
import { getSequenceWithinRange } from "@teselagen/range-utils";
import { flatMap } from "lodash-es";
import CaretPositioning, {
  selectionSaveCaretPosition
} from "./EditCaretPosition";
import { Menu, MenuItem } from "@blueprintjs/core";

import { getStructuredBases } from "../../RowItem/StackedAnnotations/getStructuredBases";

const CustomContentEditable = generateField(function CustomContentEditable({
  input,
  disabled,
  sequenceData,
  sequenceLength,
  start,
  end,
  primerBindsOn,
  forward
}) {
  const bases = input.value;
  const [hasTempError, setTempError] = useState(false);
  const inputRef = useRef(null);
  const [caretPosition, setCaretPosition] = useState({ start: 0, end: 0 });
  // React rewrites this field's innerHTML on every change, which throws away
  // the browser's own undo stack, so the field keeps one. Every value it is
  // given is recorded, wherever it came from — typing, Set From Selection, a
  // host panel writing the bases back — so undo steps through all of them.
  const undoHistory = useRef({ stack: [], i: -1, skip: false });

  const emitChange = e => {
    const newVal = e.target.innerText;
    const savedCaretPosition = CaretPositioning.saveSelection(e.currentTarget);
    setCaretPosition(savedCaretPosition);
    const [newBases, warnings] = filterSequenceString(newVal, sequenceData);

    if (warnings.length) {
      setTempError(true);
      setTimeout(() => {
        setTempError(false);
      }, 200);
    }
    const restore = selectionSaveCaretPosition(inputRef.current);

    input.onChange(newBases || "");
    setTimeout(() => {
      restore();
    }, 0);
  };

  useEffect(() => {
    CaretPositioning.restoreSelection(inputRef.current, caretPosition);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bases]);

  useEffect(() => {
    const h = undoHistory.current;
    if (h.skip) {
      h.skip = false;
      return;
    }
    if (h.stack[h.i] === bases) return;
    h.stack = h.stack.slice(0, h.i + 1);
    h.stack.push(bases);
    h.i = h.stack.length - 1;
  }, [bases]);

  const onKeyDown = e => {
    if (!(e.metaKey || e.ctrlKey) || (e.key || "").toLowerCase() !== "z") return;
    const h = undoHistory.current;
    const next = e.shiftKey ? h.i + 1 : h.i - 1;
    // swallow it either way: the editor behind the dialog has its own undo,
    // and a keystroke meant for this field must not reach the sequence
    e.preventDefault();
    e.stopPropagation();
    if (next < 0 || next >= h.stack.length) return;
    h.i = next;
    h.skip = true;
    input.onChange(h.stack[next]);
  };

  useEffect(() => {
    const el = inputRef.current;
    // only while this field is the one being typed in: otherwise clicking a
    // binding site in the list below would pull the caret back up here
    if (
      el &&
      (el === document.activeElement || el.contains(document.activeElement))
    ) {
      CaretPositioning.restoreSelection(el, caretPosition);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end, forward]);

  const basesToUse = bases || "";
  const { allBasesWithMetaData } = getStructuredBases({
    annotationRange: { start: start - 1, end: end - 1 },
    forward,
    bases: basesToUse,
    start: start - 1,
    end: end - 1,
    fullSequence: sequenceData.sequence,
    primerBindsOn,
    sequenceLength
  });
  // ove-sjojoa: the host app knows where this oligo actually hybridises --
  // bulges, 5' tails and unpaired 3' tips included -- while the compare
  // above is positional and has no idea. One base out of register and it
  // reddens everything after it, so the field contradicts the binding
  // report sitting right below it. Where the host has an opinion, take it.
  const hostStates =
    typeof window !== "undefined" && window.ovePrimerBaseStates
      ? window.ovePrimerBaseStates({
          bases: basesToUse,
          sequence: sequenceData.sequence,
          isCircular: !!sequenceData.circular,
          start: start - 1,
          end: end - 1,
          forward,
          primerBindsOn
        })
      : null;
  const classForState = {
    match: "",
    tail: "tg-tail-seq",
    mismatch: "tg-no-match-seq",
    insertion: "tg-no-match-seq",
    overhang3: "tg-no-match-seq"
  };
  let html;
  if (hostStates && hostStates.length === basesToUse.length) {
    html = basesToUse
      .split("")
      .map(
        (b, i) =>
          `<span class="${classForState[hostStates[i]] || ""}">${b}</span>`
      )
      .join("");
  } else {
    html = flatMap(
      allBasesWithMetaData,
      ({ b, isMatch, isAmbiguousMatch }) => {
        if (b === "&") return [];
        return `<span class="${
          isMatch
            ? ""
            : isAmbiguousMatch
              ? "tg-ambiguous-match-seq"
              : "tg-no-match-seq"
        }">${b}</span>`;
      }
    ).join("");
  }

  return (
    <div
      style={{
        display: "flex",
        ...(disabled ? { pointerEvents: "none" } : {})
      }}
    >
      <span
        style={{
          verticalAlign: "top",
          marginTop: 9,
          marginRight: 3,
          fontSize: 12,
          color: "grey"
        }}
      >
        5'
      </span>
      <span
        ref={inputRef}
        spellCheck="false"
        contentEditable={!disabled}
        className={classNames("bp3-input tg-custom-sequence-editable", {
          hasTempError
        })}
        onInput={emitChange}
        onKeyDown={onKeyDown}
        dangerouslySetInnerHTML={{ __html: html }} // innerHTML of the editable div
      />
      <span
        style={{
          alignSelf: "end",
          marginBottom: 9,
          marginLeft: 3,
          fontSize: 12,
          color: "grey"
        }}
      >
        3'
      </span>
    </div>
  );
});

// Shorter than this, a selection is not offered as a primer's bases.
//
// Note this only decides the field's default. A host app that renders into
// the dialog can write the bases before this field mounts -- ours does, from
// its binding-site view -- and then `bases ?? defaultValue` never reaches
// here. The host owns the threshold in that case.
const MIN_SELECTION_BASES = 12;

const RenderBases = props => {
  const {
    sequenceData,
    readOnly,
    start,
    end,
    linkedOligo,
    getLinkedOligoLink,
    useLinkedOligo,
    sequenceLength,
    primerBindsOn,
    bases,
    forward,
    defaultLinkedOligoMessage,
    change
  } = props;
  let defaultValue;
  const seqLen = sequenceData.sequence.length;
  const validate = useMemo(() => {
    return (val /* vals, props */) => {
      if (!val) return;
      if (val.length > seqLen) {
        return "Primer cannot be longer than sequence";
      }
      return;
    };
  }, [seqLen]);
  const normalizedSelection = convertRangeTo0Based({
    start,
    end
  });
  // A selection becomes the primer's bases only when it is long enough to be
  // one. With no selection, start and end are the same caret position, and
  // the "range" there is a single base; anything shorter than a primer is
  // better left for the user to paste or to take with Set From Selection.
  if (!bases) {
    let bps = getSequenceWithinRange(
      normalizedSelection,
      sequenceData.sequence
    );
    if (bps && bps.length >= MIN_SELECTION_BASES) {
      if (!forward) {
        bps = getReverseComplementSequenceString(bps);
      }
      defaultValue = bps;
    }
  }
  return (
    <div
      style={{
        borderTop: "1px solid #A7B6C2",
        borderBottom: "1px solid #A7B6C2"
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }}
      >
        <CheckboxField
          name="useLinkedOligo"
          label="Linked Oligo?"
          tooltipInfo={`Check this box to link this primer to an oligo in your Oligo Library. If the primer bases match exactly the bases of an existing oligo, it will be linked to that existing oligo. If the bases don't match, a new oligo will be created in the library.`}
          noMarginBottom
          defaultValue={useLinkedOligo ?? true}
          disabled={readOnly}
        ></CheckboxField>
        {useLinkedOligo && (
          <div
            className="tg-linked-oligo-holder"
            style={{ marginTop: -5, fontStyle: "italic", fontSize: 11 }}
          >
            {(getLinkedOligoLink && getLinkedOligoLink(props)) ||
              linkedOligo ||
              (defaultLinkedOligoMessage !== undefined
                ? defaultLinkedOligoMessage
                : "Will Be Created On Save")}
          </div>
        )}
      </div>
      {useLinkedOligo && (
        <div>
          <CustomContentEditable
            // inlineLabel
            showErrorIfUntouched
            tooltipError
            primerBindsOn={primerBindsOn}
            validate={validate}
            sequenceLength={sequenceLength}
            disabled={readOnly}
            {...props}
            defaultValue={bases ?? defaultValue}
            name="bases"
            label={
              <div className="tg-bases-label">
                <div style={{ display: "flex" }}>
                  Bases{" "}
                  <div style={{ fontSize: 10 }}>
                    {" "}
                    &nbsp; (Length: {bases ? bases.length : 0})
                  </div>
                </div>
                <div style={{ width: "fit-content" }}>
                  <DropdownButton
                    disabled={readOnly}
                    intent="primary"
                    small
                    menu={
                      <Menu>
                        <MenuItem
                          onClick={() => {
                            change("forward", true);
                            change(
                              "bases",
                              getSequenceWithinRange(
                                normalizedSelection,
                                sequenceData.sequence
                              )
                            );
                          }}
                          key="forward"
                          text="Forward"
                        ></MenuItem>
                        <MenuItem
                          onClick={() => {
                            change("forward", false);
                            change(
                              "bases",
                              getReverseComplementSequenceString(
                                getSequenceWithinRange(
                                  normalizedSelection,
                                  sequenceData.sequence
                                )
                              )
                            );
                          }}
                          key="reverse"
                          text="Reverse"
                        ></MenuItem>
                      </Menu>
                    }
                  >
                    Set From Selection
                  </DropdownButton>
                </div>
              </div>
            }
          />
          {/* The binding panel below reports length, GC and Tm together, and
              which end of the oligo binds is read off the site it finds, so
              none of that needs a second home up here. The primerBindsOn
              value itself is untouched: it is still carried on the form. */}
        </div>
      )}
    </div>
  );
};

export default AddOrEditAnnotationDialog({
  formName: "AddOrEditPrimerDialog",
  getProps: props => ({
    upsertAnnotation: props.upsertPrimer,
    annotationTypePlural: "primers",
    RenderBases
  })
});
