import {createContext, useContext, useId, useState} from "react";
import {entryLength, shopLength, parseLength, tapeLength, inchMenu} from "./shop-measure.js";

export const UnitContext = createContext("in");
export function useShopUnits() {
  const units = useContext(UnitContext);
  return {units, format: n => shopLength(n,units),
    formatCut: (n,increment) => increment==null ? shopLength(n,units) : tapeLength(n,units,increment)};
}

export function InchPicker({label, text, onPick, stock=false, min=0, max=Infinity}) {
  const {marks, value}=inchMenu(text, stock);
  return <span className="inch-picker" title="Choose a measurement in 1/64″ steps">
    <select aria-label={label+" fraction"} value={value} onChange={e=>onPick(e.target.value)}>
      <optgroup label="Inches · 1/64″ steps">{marks.map(mark=>{
        const n=parseLength(mark,"in");
        return <option key={mark} value={mark} disabled={n==null || n<min || n>max}>{mark ? mark+"″" : "Choose a size"}</option>;
      })}</optgroup>
    </select>
  </span>;
}

// Commit only edited text. Merely focusing a converted dimension must preserve it.
export function LengthField({label,shortLabel,value,onChange,automatic,stock=false,min=0,max=1000,guide,showDefaultHint=true,required=false,describedBy,fieldError=false,disabled=false}) {
  const {units} = useShopUnits();
  const [draft,setDraft] = useState(null);
  const [rejected,setRejected]=useState(false);
  const id=useId();
  const optional = automatic !== undefined;
  const display = n => entryLength(n,units);
  const current = value ?? automatic;
  const parsed = draft === null ? value : parseLength(draft,units);
  const invalid = draft !== null && (parsed === null ? !optional : !Number.isFinite(parsed) || parsed<min || parsed>max);
  const hint = !optional || required ? null : value!=null
    ? (automatic==null ? "Measured" : "Measured · clear to reset")
    : (automatic==null ? "Enter if measured" : "Automatic value");
  const descriptions=[!disabled && hint && id+"-hint", rejected && id+"-error", describedBy].filter(Boolean).join(" ");
  function finish(event) {
    if (invalid) { event.target.setCustomValidity(""); setDraft(null); setRejected(true); return; }
    if (draft !== null) { setRejected(false); onChange(parsed); }
    setDraft(null);
  }
  const text=draft ?? (current == null ? "" : display(current));
  return <div className="shop-length" data-guide={guide} data-caption={label}>
    <label htmlFor={id}>{shortLabel ?? label} <small>({units})</small></label>
    <div className="inch-entry">
      <input id={id} inputMode={units==="mm" ? "decimal" : "text"} disabled={disabled} aria-label={label + " (" + units + ")"} required={required} aria-describedby={descriptions || undefined}
        value={text}
        onChange={e=>{setRejected(false);const s=e.target.value; const n=parseLength(s,units);
          e.target.setCustomValidity(n===null && optional || Number.isFinite(n) && n>=min && n<=max ? "" : "Enter a valid measurement.");
          setDraft(s);}} aria-invalid={invalid || fieldError || undefined}
        onFocus={e=>e.target.select()} onBlur={finish} onKeyDown={e=>{
          if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}
          if(e.key==="Escape"){e.currentTarget.setCustomValidity("");setDraft(null);}
        }}/>
      {units==="in" && !disabled && <InchPicker {...{label,text,min,max,stock}} onPick={mark=>{
        setRejected(false); setDraft(null); onChange(parseLength(mark,"in"));
      }}/>}
    </div>
    {rejected && <small id={id+"-error"} role="alert">Invalid measurement. The previous value was restored.</small>}
    {!disabled && hint && <small id={id+"-hint"} className={!showDefaultHint && value==null ? "shop-sr-only" : undefined}>{hint}</small>}
  </div>;
}
