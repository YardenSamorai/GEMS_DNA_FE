// Hebrew copy shared by the photo station and its review screen. The station
// is used by office staff who work in Hebrew, so both screens are RTL.

// fetch rejects with a TypeError when no reply arrived at all: the device is
// offline, or the connection to the server dropped mid-request.
export const isNetworkError = (err) => err instanceof TypeError;

// Upload failures that are not about the photo itself.
export const uploadFailure = (err) => {
  if (!navigator.onLine) return "אין חיבור לאינטרנט. בדוק את ה־Wi‑Fi ונסה שוב.";
  if (isNetworkError(err)) return "החיבור לשרת נקטע והשרת עדיין לא חזר. התמונה לא אבדה, נסה לשלוח שוב בעוד דקה.";
  if (err.name === "AbortError") return "השרת לא ענה בזמן. נסה לשלוח שוב.";
  if (err.status === 401) return "פג תוקף ההתחברות. רענן את הדף והתחבר מחדש.";
  if (err.status === 403) return "אין לך הרשאה לצלם אבנים. פנה למנהל.";
  if (err.status === 404) return "המק״ט לא נמצא במלאי האבנים או התכשיטים. בדוק את המדבקה.";
  if (err.status === 413) return "התמונה גדולה מדי. צלם שוב מהמצלמה.";
  if (err.status === 422) return "לא הצלחנו לקרוא את הקובץ כתמונה. צלם שוב או בחר קובץ JPG.";
  return "משהו השתבש בשרת. התמונה לא אבדה, נסה לשלוח שוב.";
};

// What to put in front of the camera, by the parcel's grouping type.
const IN_BOX = " אם הן בקופסת תצוגה, הנח את הקופסה על הסימון וצלם אותה.";
export const groupingHint = (groupingType, stones) => {
  const t = String(groupingType || "").toLowerCase();
  if (t === "pair") return "זוג: צלם את שתי האבנים יחד באותה תמונה.";
  if (t === "set") return `סט: צלם את כל ${stones > 1 ? stones + " " : ""}האבנים יחד באותה תמונה.${IN_BOX}`;
  if (t === "parcel") return `פרצל: צלם את כל הפרצל יחד באותה תמונה.${IN_BOX}`;
  return null;
};

export const KIND_LABELS = [
  ["all", "הכל"],
  ["single", "בודדות"],
  ["pair", "זוגות"],
  ["set", "סטים"],
  ["parcel", "פרצלים"],
];

export const kindLabel = (groupingType) =>
  ({ single: "אבן בודדת", pair: "זוג", set: "סט", parcel: "פרצל" })[String(groupingType || "").toLowerCase()] || "פרצל";

export const itemKind = (item) => (item.itemType === "jewelry" ? "תכשיט" : kindLabel(item.groupingType));

export const when = (iso) =>
  iso ? new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

export const stoneLine = (s) =>
  (s.itemType === "jewelry"
    ? [s.category, s.metal, s.weightCt ? `${s.weightCt}ct` : null]
    : [s.category, s.shape, s.weightCt ? `${s.weightCt}ct` : null, s.stones > 1 ? `${s.stones} אבנים` : null]
  )
    .filter(Boolean)
    .join(" · ");
