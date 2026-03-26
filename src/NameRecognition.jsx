import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://bknfffjcvvvvievgpqqv.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJrbmZmZmpjdnZ2dmlldmdwcXF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ1MDE2MzIsImV4cCI6MjA5MDA3NzYzMn0.YRzNSfrlVV1fNnVOsVKfBjXBRHyTTxK_y1iGNyguoko"
);

const SUBMITTED_KEY = "name-recognition-submitted";

export default function NameRecognition() {
  const [names, setNames] = useState([]);
  const [view, setView] = useState("vote");
  const [currentName, setCurrentName] = useState(null);
  const [submitInput, setSubmitInput] = useState("");
  const [lookupInput, setLookupInput] = useState("");
  const [lookupBirthday, setLookupBirthday] = useState("");
  const [lookupResult, setLookupResult] = useState(null);
  const [toast, setToast] = useState(null);
  const [voted, setVoted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [animKey, setAnimKey] = useState(0);
  const [birthday, setBirthday] = useState("");
  const [consented, setConsented] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [votedIds, setVotedIds] = useState(new Set());

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2200);
  };

  const normalize = (name) => name.trim().toLowerCase().replace(/\s+/g, " ");

  const pickRandom = (data, extraVotedIds) => {
    const list = data || names;
    const seen = extraVotedIds || votedIds;
    const remaining = list.filter((n) => !seen.has(n.id));
    if (remaining.length === 0) {
      setCurrentName(null);
      return;
    }
    const item = remaining[Math.floor(Math.random() * remaining.length)];
    setCurrentName(item);
    setVoted(false);
    setAnimKey((k) => k + 1);
  };

  const fetchNames = async () => {
    const { data, error } = await supabase.from("names").select("*");
    if (error) {
      console.error("Fetch error:", error);
      return [];
    }
    return data || [];
  };

  useEffect(() => {
    const init = async () => {
      const data = await fetchNames();
      setNames(data);
      pickRandom(data);
      if (localStorage.getItem(SUBMITTED_KEY)) setHasSubmitted(true);
      setLoading(false);
    };
    init();
  }, []);

  const handleVote = async (isYes) => {
    if (!currentName || voted) return;
    const field = isYes ? "yes_count" : "no_count";
    const newVal = (isYes ? currentName.yes_count : currentName.no_count) + 1;

    const { error } = await supabase
      .from("names")
      .update({ [field]: newVal })
      .eq("id", currentName.id);

    if (error) {
      showToast("Vote failed, try again", "error");
      return;
    }

    const updatedName = { ...currentName, [field]: newVal };
    const updatedNames = names.map((n) => (n.id === currentName.id ? updatedName : n));
    const newVotedIds = new Set(votedIds);
    newVotedIds.add(currentName.id);
    setVotedIds(newVotedIds);
    setNames(updatedNames);
    setCurrentName(updatedName);
    setVoted(true);
    setTimeout(() => pickRandom(updatedNames, newVotedIds), 1200);
  };

  const handleSubmit = async () => {
    if (hasSubmitted) {
      showToast("You've already submitted your name", "error");
      return;
    }
    const trimmed = submitInput.trim();
    if (!trimmed) return;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 2) {
      showToast("Enter a first and last name", "error");
      return;
    }
    if (!birthday) {
      showToast("Enter your birthday to verify", "error");
      return;
    }
    if (!consented) {
      showToast("You must consent before submitting", "error");
      return;
    }
    const key = normalize(trimmed);
    const display = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ");

    const { data, error } = await supabase
      .from("names")
      .insert([{ key, display, yes_count: 0, no_count: 0, dob: birthday }])
      .select();

    if (error) {
      if (error.code === "23505") {
        showToast("That name is already in the system!", "error");
      } else {
        showToast("Something went wrong, try again", "error");
        console.error("Insert error:", error);
      }
      return;
    }

    setNames([...names, data[0]]);
    localStorage.setItem(SUBMITTED_KEY, "true");
    setHasSubmitted(true);
    setSubmitInput("");
    setBirthday("");
    setConsented(false);
    showToast(`${display} added!`);
  };

  const handleLookup = async () => {
    const key = normalize(lookupInput);
    if (!key) return;
    if (!lookupBirthday) {
      showToast("Enter their birthday to view score", "error");
      return;
    }

    const { data, error } = await supabase
      .from("names")
      .select("*")
      .eq("key", key)
      .single();

    if (error || !data) {
      setLookupResult("not_found");
      return;
    }

    if (data.dob === lookupBirthday) {
      setLookupResult(data);
    } else {
      setLookupResult("wrong_birthday");
    }
  };

  const getScore = (entry) => {
    const total = entry.yes_count + entry.no_count;
    if (total === 0) return null;
    return entry.yes_count / total;
  };

  const totalVoters = (entry) => entry.yes_count + entry.no_count;

  if (loading) {
    return (
      <div style={styles.loadingWrap}>
        <div style={styles.loadingDot} />
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.bgCircle1} />
      <div style={styles.bgCircle2} />

      <div style={styles.header}>
        <h1 style={styles.title}>NAME RECOGNITION</h1>
        <p style={styles.subtitle}>do you know them?</p>
      </div>

      <div style={styles.nav}>
        {[
          { key: "vote", label: "Vote" },
          { key: "submit", label: "Submit" },
          { key: "lookup", label: "Lookup" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setView(tab.key);
              if (tab.key === "vote") pickRandom(names);
              setLookupResult(null);
              setLookupBirthday("");
            }}
            style={{
              ...styles.tab,
              ...(view === tab.key ? styles.tabActive : {}),
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={styles.content}>
        {view === "vote" && (
          <div style={styles.voteSection}>
            {currentName ? (
              <div key={animKey} style={styles.nameCardWrap}>
                <div style={styles.nameCard}>
                  <span style={styles.nameLabel}>Do you recognize...</span>
                  <span style={styles.nameDisplay}>{currentName.display}</span>
                </div>
                {!voted ? (
                  <div style={styles.voteButtons}>
                    <button
                      style={{ ...styles.voteBtn, ...styles.voteBtnNo }}
                      onClick={() => handleVote(false)}
                    >
                      Nope
                    </button>
                    <button
                      style={{ ...styles.voteBtn, ...styles.voteBtnYes }}
                      onClick={() => handleVote(true)}
                    >
                      Yes!
                    </button>
                  </div>
                ) : (
                  <p style={styles.nextHint}>Vote recorded! Loading next...</p>
                )}
              </div>
            ) : (
              <div style={styles.emptyState}>
                <span style={styles.emptyIcon}>{names.length === 0 ? "🎭" : "🎉"}</span>
                <p style={styles.emptyText}>
                  {names.length === 0 ? "No names yet!" : "You've voted on everyone!"}
                </p>
                <p style={styles.emptySubtext}>
                  {names.length === 0
                    ? <>Switch to <strong>Submit</strong> to add yourself.</>
                    : "Check back later as more people join."}
                </p>
              </div>
            )}
          </div>
        )}

        {view === "submit" && (
          <div style={styles.submitSection}>
            {hasSubmitted ? (
              <div style={styles.alreadySubmitted}>
                <span style={{ fontSize: "36px", display: "block", marginBottom: "12px" }}>✅</span>
                <p style={{ fontSize: "18px", fontWeight: 700, color: "#c8b8a8", margin: "0 0 6px" }}>
                  You've already submitted your name
                </p>
                <p style={{ fontSize: "13px", color: "#5a5560", margin: 0 }}>
                  Head to <strong>Vote</strong> or <strong>Lookup</strong> to see how you're doing.
                </p>
              </div>
            ) : (
              <>
                <p style={styles.sectionDesc}>
                  Add your name to the index.
                </p>
                <input
                  style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
                  placeholder="Your First and Last Name"
                  value={submitInput}
                  onChange={(e) => setSubmitInput(e.target.value)}
                />
                <div style={{ width: "100%" }}>
                  <label style={styles.fieldLabel}>Birthday (to verify you're submitting yourself)</label>
                  <input
                    type="date"
                    style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                  />
                </div>
                <label
                  style={styles.consentRow}
                  onClick={() => setConsented(!consented)}
                >
                  <div style={{
                    ...styles.checkbox,
                    ...(consented ? styles.checkboxChecked : {}),
                  }}>
                    {consented && <span style={styles.checkmark}>✓</span>}
                  </div>
                  <span style={styles.consentText}>
                    I consent to my name being used in this local name recognition index, keeping in mind the feelings I may experience.
                  </span>
                </label>
                <button
                  style={{
                    ...styles.submitBtn,
                    width: "100%",
                    padding: "16px",
                    opacity: consented && submitInput.trim() && birthday ? 1 : 0.4,
                    cursor: consented && submitInput.trim() && birthday ? "pointer" : "not-allowed",
                  }}
                  onClick={handleSubmit}
                >
                  Submit My Name
                </button>
                <p style={styles.inputHint}>
                  {names.length} name{names.length !== 1 ? "s" : ""} in the index
                </p>
              </>
            )}
          </div>
        )}

        {view === "lookup" && (
          <div style={styles.lookupSection}>
            <p style={styles.sectionDesc}>
              Look up your Recognition Score.
            </p>
            <input
              style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
              placeholder="Search by name"
              value={lookupInput}
              onChange={(e) => {
                setLookupInput(e.target.value);
                setLookupResult(null);
              }}
            />
            <div style={{ width: "100%" }}>
              <label style={styles.fieldLabel}>Birthday</label>
              <input
                type="date"
                style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
                value={lookupBirthday}
                onChange={(e) => {
                  setLookupBirthday(e.target.value);
                  setLookupResult(null);
                }}
              />
            </div>
            <button
              style={{
                ...styles.submitBtn,
                width: "100%",
                padding: "16px",
                opacity: lookupInput.trim() && lookupBirthday ? 1 : 0.4,
                cursor: lookupInput.trim() && lookupBirthday ? "pointer" : "not-allowed",
              }}
              onClick={handleLookup}
            >
              Find
            </button>
            {lookupResult && lookupResult !== "not_found" && lookupResult !== "wrong_birthday" && (
              <div style={styles.lookupCard}>
                <span style={styles.lookupName}>{lookupResult.display}</span>
                <div style={styles.scoreRow}>
                  <div style={styles.scoreMeter}>
                    <div
                      style={{
                        ...styles.scoreMeterFill,
                        width: `${(getScore(lookupResult) ?? 0) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                <div style={styles.scoreDetails}>
                  <span style={styles.scoreNum}>
                    {getScore(lookupResult) !== null
                      ? `${Math.round(getScore(lookupResult) * 100)}%`
                      : "—"}
                  </span>
                  <span style={styles.scoreLabel}>
                    recognized · {totalVoters(lookupResult)} vote{totalVoters(lookupResult) !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            )}
            {lookupResult === "not_found" && (
              <div style={styles.notFound}>
                <p>Not found. Submit their name first!</p>
              </div>
            )}
            {lookupResult === "wrong_birthday" && (
              <div style={styles.notFound}>
                <p>Birthday doesn't match. You can only look up a score with the correct birthday.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div
          style={{
            ...styles.toast,
            ...(toast.type === "error" ? styles.toastError : {}),
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    position: "relative",
    minHeight: "100vh",
    background: "#0a0a0f",
    fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
    color: "#e8e4df",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "40px 20px 60px",
  },
  bgCircle1: {
    position: "absolute",
    top: "-120px",
    right: "-80px",
    width: "400px",
    height: "400px",
    borderRadius: "50%",
    background: "radial-gradient(circle, rgba(200,120,80,0.15) 0%, transparent 70%)",
    pointerEvents: "none",
  },
  bgCircle2: {
    position: "absolute",
    bottom: "-100px",
    left: "-60px",
    width: "350px",
    height: "350px",
    borderRadius: "50%",
    background: "radial-gradient(circle, rgba(90,100,200,0.12) 0%, transparent 70%)",
    pointerEvents: "none",
  },
  header: {
    textAlign: "center",
    marginBottom: "32px",
    position: "relative",
    zIndex: 1,
  },
  title: {
    fontSize: "clamp(28px, 6vw, 44px)",
    fontWeight: 800,
    letterSpacing: "0.06em",
    margin: 0,
    background: "linear-gradient(135deg, #f0c27f, #fc5c7d)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    lineHeight: 1.1,
  },
  subtitle: {
    fontSize: "15px",
    color: "#7a7580",
    marginTop: "6px",
    fontStyle: "italic",
    letterSpacing: "0.12em",
  },
  nav: {
    display: "flex",
    gap: "4px",
    background: "rgba(255,255,255,0.04)",
    borderRadius: "14px",
    padding: "4px",
    marginBottom: "32px",
    position: "relative",
    zIndex: 1,
    border: "1px solid rgba(255,255,255,0.06)",
  },
  tab: {
    padding: "10px 28px",
    borderRadius: "11px",
    border: "none",
    background: "transparent",
    color: "#7a7580",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.2s",
    fontFamily: "inherit",
    letterSpacing: "0.02em",
  },
  tabActive: {
    background: "rgba(255,255,255,0.08)",
    color: "#f0c27f",
  },
  content: {
    width: "100%",
    maxWidth: "420px",
    position: "relative",
    zIndex: 1,
  },
  voteSection: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  },
  nameCardWrap: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "100%",
    animation: "fadeSlideIn 0.35s ease-out",
  },
  nameCard: {
    width: "100%",
    background: "linear-gradient(145deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02))",
    borderRadius: "20px",
    padding: "40px 28px 32px",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    border: "1px solid rgba(255,255,255,0.06)",
    backdropFilter: "blur(10px)",
  },
  nameLabel: {
    fontSize: "13px",
    color: "#7a7580",
    textTransform: "uppercase",
    letterSpacing: "0.15em",
    fontWeight: 600,
  },
  nameDisplay: {
    fontSize: "clamp(26px, 5vw, 34px)",
    fontWeight: 800,
    color: "#f5f0eb",
    letterSpacing: "0.01em",
    lineHeight: 1.2,
    margin: "8px 0",
  },
  voteButtons: {
    display: "flex",
    gap: "14px",
    marginTop: "24px",
    width: "100%",
  },
  voteBtn: {
    flex: 1,
    padding: "16px",
    borderRadius: "14px",
    border: "none",
    fontSize: "16px",
    fontWeight: 700,
    cursor: "pointer",
    transition: "all 0.15s",
    fontFamily: "inherit",
    letterSpacing: "0.03em",
  },
  voteBtnYes: {
    background: "linear-gradient(135deg, #2a6b4a, #1e4d36)",
    color: "#a8e6c3",
    border: "1px solid rgba(168,230,195,0.15)",
  },
  voteBtnNo: {
    background: "linear-gradient(135deg, #5a2a2a, #3d1e1e)",
    color: "#e6a8a8",
    border: "1px solid rgba(230,168,168,0.15)",
  },
  nextHint: {
    marginTop: "20px",
    fontSize: "13px",
    color: "#5a5560",
    fontStyle: "italic",
  },
  emptyState: {
    textAlign: "center",
    padding: "48px 20px",
  },
  emptyIcon: {
    fontSize: "48px",
    display: "block",
    marginBottom: "12px",
  },
  emptyText: {
    fontSize: "20px",
    fontWeight: 700,
    color: "#c8b8a8",
    margin: "0 0 4px",
  },
  emptySubtext: {
    fontSize: "14px",
    color: "#5a5560",
  },
  submitSection: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "14px",
  },
  alreadySubmitted: {
    textAlign: "center",
    padding: "48px 20px",
  },
  lookupSection: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "16px",
  },
  sectionDesc: {
    fontSize: "14px",
    color: "#7a7580",
    textAlign: "center",
    margin: 0,
  },
  input: {
    flex: 1,
    padding: "14px 18px",
    borderRadius: "12px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.04)",
    color: "#e8e4df",
    fontSize: "15px",
    fontFamily: "inherit",
    outline: "none",
    transition: "border-color 0.2s",
  },
  submitBtn: {
    padding: "14px 24px",
    borderRadius: "12px",
    border: "none",
    background: "linear-gradient(135deg, #f0c27f, #e0a060)",
    color: "#1a1a1f",
    fontSize: "14px",
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    letterSpacing: "0.02em",
    whiteSpace: "nowrap",
  },
  inputHint: {
    fontSize: "13px",
    color: "#5a5560",
  },
  fieldLabel: {
    display: "block",
    fontSize: "12px",
    color: "#7a7580",
    marginBottom: "6px",
    letterSpacing: "0.04em",
    fontWeight: 600,
  },
  consentRow: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    cursor: "pointer",
    padding: "14px 16px",
    borderRadius: "12px",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    width: "100%",
    boxSizing: "border-box",
    userSelect: "none",
  },
  checkbox: {
    width: "20px",
    height: "20px",
    minWidth: "20px",
    borderRadius: "6px",
    border: "2px solid rgba(255,255,255,0.15)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "all 0.15s",
    marginTop: "1px",
  },
  checkboxChecked: {
    background: "linear-gradient(135deg, #f0c27f, #e0a060)",
    borderColor: "transparent",
  },
  checkmark: {
    color: "#1a1a1f",
    fontSize: "13px",
    fontWeight: 800,
    lineHeight: 1,
  },
  consentText: {
    fontSize: "13px",
    color: "#9a95a0",
    lineHeight: 1.5,
  },
  lookupCard: {
    width: "100%",
    background: "rgba(255,255,255,0.04)",
    borderRadius: "16px",
    padding: "24px",
    border: "1px solid rgba(255,255,255,0.06)",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginTop: "8px",
  },
  lookupName: {
    fontSize: "22px",
    fontWeight: 800,
    color: "#f5f0eb",
    textAlign: "center",
  },
  scoreRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  scoreMeter: {
    flex: 1,
    height: "10px",
    borderRadius: "5px",
    background: "rgba(255,255,255,0.06)",
    overflow: "hidden",
  },
  scoreMeterFill: {
    height: "100%",
    borderRadius: "5px",
    background: "linear-gradient(90deg, #f0c27f, #fc5c7d)",
    transition: "width 0.5s ease",
  },
  scoreDetails: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "center",
    gap: "8px",
  },
  scoreNum: {
    fontSize: "28px",
    fontWeight: 800,
    background: "linear-gradient(135deg, #f0c27f, #fc5c7d)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  scoreLabel: {
    fontSize: "13px",
    color: "#7a7580",
  },
  notFound: {
    marginTop: "8px",
    padding: "20px",
    background: "rgba(255,255,255,0.03)",
    borderRadius: "12px",
    textAlign: "center",
    color: "#7a7580",
    fontSize: "14px",
  },
  toast: {
    position: "fixed",
    bottom: "24px",
    left: "50%",
    transform: "translateX(-50%)",
    padding: "12px 24px",
    borderRadius: "12px",
    background: "rgba(42,107,74,0.9)",
    color: "#a8e6c3",
    fontSize: "14px",
    fontWeight: 600,
    backdropFilter: "blur(8px)",
    zIndex: 100,
    animation: "fadeSlideIn 0.25s ease-out",
  },
  toastError: {
    background: "rgba(90,42,42,0.9)",
    color: "#e6a8a8",
  },
  loadingWrap: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: "100vh",
    background: "#0a0a0f",
  },
  loadingDot: {
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    background: "#f0c27f",
    animation: "pulse 1s ease infinite",
  },
};

if (typeof document !== "undefined") {
  const style = document.createElement("style");
  style.textContent = `
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap');
    @keyframes fadeSlideIn {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes pulse {
      0%, 100% { opacity: 0.4; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.3); }
    }
    input::placeholder { color: #4a4550; }
    input:focus { border-color: rgba(240,194,127,0.3) !important; }
    input[type="date"] { color-scheme: dark; }
    button:hover { opacity: 0.88; }
    button:active { transform: scale(0.97); }
  `;
  document.head.appendChild(style);
}
