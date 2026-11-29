import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronRight, ExternalLink, Trash2 } from "lucide-react";
import { fetchCaptures, fetchStatus, removeCapture } from "../../services/photoStationApi";
import { stoneLine, when } from "./photoText";
import "./photos.css";

/* =============================================================================
 * Recent photos — everything the station saved in DNA, newest first, for a
 * manager to look over. Shots go into DNA as they are taken; one that came
 * out wrong (blurred, the wrong stone, the lightbox off) is removed here and
 * drops out of the item's gallery. Removed shots stay listed, with who
 * removed them.
 * ========================================================================== */

const TABS = [
  ["approved", "ב־DNA"],
  ["removed", "הוסרו"],
];

const Note = ({ tone, children }) => (
  <div className={`ph-note ph-note--${tone}`}>
    <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />
    <div>{children}</div>
  </div>
);

const PhotoCard = ({ item, onRemoved }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isStone = item.itemType !== "jewelry";
  const stone = { sku: item.sku, itemType: item.itemType, ...(item.stone || {}) };

  const remove = async () => {
    if (!window.confirm(`להסיר את התמונה של ${item.sku} מ־DNA?`)) return;
    setBusy(true);
    setError("");
    try {
      onRemoved(await removeCapture(item.id));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <article className="ph-card ph-review">
      <div className="ph-shot">
        {item.imageUrl && (
          <img src={item.imageUrl} alt={item.sku} loading="lazy" style={item.status === "removed" ? { opacity: 0.45 } : undefined} />
        )}
        {item.imageUrl && (
          <a className="ph-open" href={item.imageUrl} target="_blank" rel="noreferrer">
            גודל מלא
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="ph-review-body">
        <div className="ph-review-top">
          <div style={{ minWidth: 0 }}>
            <div className="ph-review-sku">{item.sku}</div>
            <div className="ph-review-meta">
              {[isStone ? null : "תכשיט", stone.title, stoneLine(stone), stone.location].filter(Boolean).join(" · ")}
            </div>
          </div>
          <div className="ph-review-meta" style={{ textAlign: "left", flex: "none" }}>
            {item.capturedBy || "?"}
            <br />
            {when(item.capturedAt)}
          </div>
        </div>

        {error && <Note tone="bad">ההסרה נכשלה: {error}</Note>}

        {item.status === "approved" ? (
          <div className="ph-review-actions">
            <button type="button" className="ph-btn ph-btn--danger ph-btn--sm" onClick={remove} disabled={busy}>
              <Trash2 size={15} aria-hidden="true" />
              {busy ? "מסיר…" : "הסר מ־DNA"}
            </button>
          </div>
        ) : (
          <div className="ph-review-meta">
            <span className="ph-pill ph-pill--rejected">הוסרה</span> {item.removedBy || "?"} · {when(item.removedAt)}
          </div>
        )}
      </div>
    </article>
  );
};

export default function PhotoReview() {
  const [tab, setTab] = useState("approved");
  const [items, setItems] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    fetchCaptures(tab)
      .then((r) => setItems(r.items))
      .catch((e) => {
        setItems([]);
        setError(e.status === 403 ? "רק מנהלים יכולים לראות את כל התמונות." : e.message);
      });
  }, [tab]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  useEffect(() => {
    fetchStatus().then(setStatus).catch(() => {});
  }, []);

  return (
    <div className="ph" dir="rtl">
      <div className="ph-page ph-page--wide">
        <Link to="/photos" className="ph-back" style={{ textDecoration: "none" }}>
          <ChevronRight size={20} aria-hidden="true" />
          עמדת הצילום
        </Link>

        <header className="ph-head" style={{ marginTop: 4 }}>
          <div>
            <h1 className="ph-title">תמונות אחרונות</h1>
            <p className="ph-sub">כל מה שצולם בעמדה נשמר ב־DNA מיד. תמונה שלא יצאה טובה אפשר להסיר, והיא יורדת מהגלריה של הפריט.</p>
          </div>
        </header>

        {status && !status.storage && (
          <div className="ph-notes" style={{ marginTop: 0, marginBottom: 16 }}>
            <Note tone="bad">אחסון התמונות לא מוגדר בשרת. אי אפשר לשמור תמונות.</Note>
          </div>
        )}

        <div className="ph-toolbar">
          <div className="ph-seg" role="group" aria-label="סטטוס">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {label}
                {tab === id && items && <small>{items.length}</small>}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="ph-notes" style={{ marginTop: 0, marginBottom: 16 }}>
            <Note tone="bad">{error}</Note>
          </div>
        )}

        {!items ? (
          <div className="ph-grid" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ph-card ph-review">
                <div className="ph-skel" style={{ aspectRatio: "1", borderRadius: 0 }} />
                <div className="ph-review-body">
                  <div className="ph-skel" style={{ width: "45%", height: 18 }} />
                  <div className="ph-skel" style={{ width: "70%", height: 12 }} />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="ph-card ph-empty">
            <b>{tab === "approved" ? "עוד לא צולמו תמונות" : "לא הוסרו תמונות"}</b>
          </div>
        ) : (
          <div className="ph-grid">
            {items.map((item) => (
              <PhotoCard
                key={item.id}
                item={item}
                onRemoved={(removed) => setItems((list) => list.filter((i) => i.id !== removed.id))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
