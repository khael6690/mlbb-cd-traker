import { useState, useEffect, useRef, useCallback } from "react";

// ─── GANTI DENGAN URL FIREBASE KAMU ────────────────────────────────────────
const FIREBASE_URL = "YOUR_FIREBASE_REALTIME_DATABASE_URL";
// ───────────────────────────────────────────────────────────────────────────

const ROLES = [
  { id: "jungler", name: "Jungler", icon: "🌿", color: "#4ade80" },
  { id: "mid", name: "Mid Laner", icon: "🔮", color: "#a78bfa" },
  { id: "gold", name: "Gold Laner", icon: "🏹", color: "#fbbf24" },
  { id: "exp", name: "EXP Laner", icon: "⚔️", color: "#f87171" },
  { id: "roamer", name: "Roamer", icon: "🛡️", color: "#60a5fa" },
];

const SPELLS = [
  { id: "retribution", name: "Retribution", cd: 35, icon: "🪓" },
  { id: "flameshot", name: "Flameshot", cd: 50, icon: "🔥" },
  { id: "inspire", name: "Inspire", cd: 75, icon: "✨" },
  { id: "vengeance", name: "Vengeance", cd: 75, icon: "💢" },
  { id: "aegis", name: "Aegis", cd: 75, icon: "🫧" },
  { id: "execute", name: "Execute", cd: 90, icon: "💀" },
  { id: "sprint", name: "Sprint", cd: 100, icon: "💨" },
  { id: "purify", name: "Purify", cd: 100, icon: "🌀" },
  { id: "revitalize", name: "Revitalize", cd: 100, icon: "💚" },
  { id: "flicker", name: "Flicker", cd: 120, icon: "⚡" },
  { id: "arrival", name: "Arrival", cd: 150, icon: "🌐" },
];

const DEFAULT_ASSIGN = {
  jungler: "retribution",
  mid: "flicker",
  gold: "flicker",
  exp: "vengeance",
  roamer: "flicker",
};

function genRoomCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function useFirebase(roomCode) {
  const [roomData, setRoomData] = useState(null);
  const [connected, setConnected] = useState(false);
  const esRef = useRef(null);
  const dbUrl = roomCode ? `${FIREBASE_URL}/rooms/${roomCode}` : null;

  useEffect(() => {
    if (!dbUrl) return;
    const es = new EventSource(`${dbUrl}.json`);
    esRef.current = es;
    es.onopen = () => setConnected(true);
    es.addEventListener("put", (e) => {
      try {
        const d = JSON.parse(e.data);
        if (d.path === "/") {
          setRoomData(d.data);
        } else {
          setRoomData((prev) => {
            if (!prev) return prev;
            const pathParts = d.path.split("/").filter(Boolean);
            const newState = JSON.parse(JSON.stringify(prev));
            let curr = newState;
            for (let i = 0; i < pathParts.length - 1; i++) {
              if (!curr[pathParts[i]]) curr[pathParts[i]] = {};
              curr = curr[pathParts[i]];
            }
            curr[pathParts[pathParts.length - 1]] = d.data;
            return newState;
          });
        }
      } catch {}
    });
    es.addEventListener("patch", (e) => {
      try {
        const d = JSON.parse(e.data);
        setRoomData((prev) => {
          if (!prev) return prev;
          const newState = JSON.parse(JSON.stringify(prev));
          let curr = newState;
          if (d.path !== "/") {
            const pathParts = d.path.split("/").filter(Boolean);
            for (let i = 0; i < pathParts.length; i++) {
              if (!curr[pathParts[i]]) curr[pathParts[i]] = {};
              curr = curr[pathParts[i]];
            }
          }
          for (const key in d.data) {
            const keyParts = key.split("/").filter(Boolean);
            let target = curr;
            for (let i = 0; i < keyParts.length - 1; i++) {
              if (!target[keyParts[i]]) target[keyParts[i]] = {};
              target = target[keyParts[i]];
            }
            target[keyParts[keyParts.length - 1]] = d.data[key];
          }
          return newState;
        });
      } catch {}
    });
    es.onerror = () => setConnected(false);
    return () => es.close();
  }, [dbUrl]);

  const patch = useCallback(
    async (value) => {
      if (!dbUrl) return;
      await fetch(`${dbUrl}.json`, {
        method: "PATCH",
        body: JSON.stringify(value),
      });
    },
    [dbUrl],
  );

  const initRoom = useCallback(
    async (spells) => {
      if (!dbUrl) return;
      const timers = {};
      ROLES.forEach((r) => {
        timers[r.id] = { endAt: 0, spell: spells[r.id], by: "" };
      });
      await fetch(`${dbUrl}.json`, {
        method: "PUT",
        body: JSON.stringify({ spells, timers, createdAt: Date.now() }),
      });
    },
    [dbUrl],
  );

  return { roomData, connected, patch, initRoom };
}

export default function App() {
  const [screen, setScreen] = useState("home");
  const [roomCode, setRoomCode] = useState("");
  const [inputCode, setInputCode] = useState("");
  const [spellAssign, setSpellAssign] = useState({ ...DEFAULT_ASSIGN });
  const [playerName, setPlayerName] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const { roomData, connected, patch, initRoom } = useFirebase(roomCode);

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    if (roomData?.spells) setSpellAssign(roomData.spells);
  }, [roomData]);

  const handleCreateRoom = () => {
    if (!playerName.trim()) {
      setError("Masukkan nama kamu dulu!");
      return;
    }
    setRoomCode(genRoomCode());
    setScreen("create");
  };

  const handleStartGame = async () => {
    await initRoom(spellAssign);
    setScreen("game");
  };

  const handleJoinRoom = () => {
    if (!playerName.trim()) {
      setError("Masukkan nama kamu dulu!");
      return;
    }
    if (inputCode.trim().length < 4) {
      setError("Kode room tidak valid!");
      return;
    }
    setRoomCode(inputCode.trim().toUpperCase());
    setScreen("game");
  };

  const triggerSpell = async (roleId) => {
    const spellId = spellAssign[roleId];
    const spell = SPELLS.find((s) => s.id === spellId);
    if (!spell) return;
    const endAt = Date.now() + spell.cd * 1000;
    await patch({
      [`timers/${roleId}`]: {
        endAt,
        spell: spellId,
        by: playerName || "Anonim",
      },
    });
  };

  const resetSpell = async (roleId) => {
    await patch({
      [`timers/${roleId}`]: { endAt: 0, spell: spellAssign[roleId], by: "" },
    });
  };

  const getRemaining = (roleId) => {
    const t = roomData?.timers?.[roleId];
    if (!t?.endAt) return 0;
    return Math.max(0, Math.ceil((t.endAt - now) / 1000));
  };

  const isOnCD = (roleId) => getRemaining(roleId) > 0;

  const getProgress = (roleId) => {
    const rem = getRemaining(roleId);
    const spell = SPELLS.find(
      (s) =>
        s.id === (roomData?.timers?.[roleId]?.spell || spellAssign[roleId]),
    );
    if (!spell || rem <= 0) return 0;
    return (rem / spell.cd) * 100;
  };

  const fmtTime = (sec) => {
    if (sec <= 0) return null;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}:${s.toString().padStart(2, "0")}` : `${s}s`;
  };

  // ── HOME ──────────────────────────────────────────────────────────────────
  if (screen === "home")
    return (
      <div style={S.bg}>
        <div style={S.wrap}>
          <div style={{ textAlign: "center", marginBottom: 32 }}>
            <div style={{ fontSize: 52 }}>⚔️</div>
            <h1 style={{ margin: "8px 0 4px", fontSize: 26, color: "#c4b5fd" }}>
              MLBB CD Tracker
            </h1>
            <p style={{ color: "#64748b", fontSize: 13, margin: 0 }}>
              Real-time · 5 Player · 1 Room
            </p>
          </div>
          <input
            placeholder="Nama kamu (contoh: Marksman)"
            value={playerName}
            onChange={(e) => {
              setPlayerName(e.target.value);
              setError("");
            }}
            style={S.input}
          />
          {error && (
            <p
              style={{ color: "#f87171", fontSize: 12, margin: "-8px 0 12px" }}
            >
              {error}
            </p>
          )}
          <button
            onClick={handleCreateRoom}
            style={{
              ...S.btn,
              background: "linear-gradient(135deg,#7c3aed,#4f46e5)",
              marginBottom: 10,
            }}
          >
            🏠 Buat Room Baru
          </button>
          <button
            onClick={() => {
              if (!playerName.trim()) {
                setError("Masukkan nama kamu!");
                return;
              }
              setScreen("join");
            }}
            style={{
              ...S.btn,
              background: "linear-gradient(135deg,#0f766e,#0891b2)",
            }}
          >
            🔗 Gabung Room
          </button>
          <div
            style={{
              marginTop: 24,
              background: "rgba(255,255,255,0.04)",
              borderRadius: 12,
              padding: 14,
              border: "1px solid #1e293b",
            }}
          >
            <p
              style={{
                margin: "0 0 6px",
                color: "#7c3aed",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              📋 CARA PAKAI
            </p>
            <p
              style={{
                margin: 0,
                color: "#64748b",
                fontSize: 12,
                lineHeight: 1.8,
              }}
            >
              1. 1 player buat room → share kode ke 4 teman
              <br />
              2. Semua gabung dengan kode yang sama
              <br />
              3. Siapapun tap PAKAI → semua 5 player langsung update
            </p>
          </div>
        </div>
      </div>
    );

  // ── JOIN ──────────────────────────────────────────────────────────────────
  if (screen === "join")
    return (
      <div style={S.bg}>
        <div style={S.wrap}>
          <button onClick={() => setScreen("home")} style={S.back}>
            ← Kembali
          </button>
          <h2 style={{ color: "#c4b5fd", marginBottom: 20 }}>🔗 Gabung Room</h2>
          <input
            placeholder="Kode Room (contoh: AB1C2D)"
            value={inputCode}
            onChange={(e) => {
              setInputCode(e.target.value.toUpperCase());
              setError("");
            }}
            style={{
              ...S.input,
              textAlign: "center",
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: 6,
            }}
          />
          {error && <p style={{ color: "#f87171", fontSize: 12 }}>{error}</p>}
          <button
            onClick={handleJoinRoom}
            style={{
              ...S.btn,
              background: "linear-gradient(135deg,#0f766e,#0891b2)",
            }}
          >
            ✅ Gabung Sekarang
          </button>
        </div>
      </div>
    );

  // ── CREATE / SETUP ────────────────────────────────────────────────────────
  if (screen === "create")
    return (
      <div style={S.bg}>
        <div style={{ ...S.wrap, maxWidth: 520 }}>
          <button onClick={() => setScreen("home")} style={S.back}>
            ← Kembali
          </button>
          <div
            style={{
              background: "rgba(124,58,237,0.15)",
              border: "1px solid #7c3aed",
              borderRadius: 12,
              padding: "12px 16px",
              marginBottom: 20,
            }}
          >
            <p style={{ margin: "0 0 2px", color: "#a78bfa", fontSize: 12 }}>
              Kode Room:
            </p>
            <p
              style={{
                margin: 0,
                fontSize: 28,
                fontWeight: 900,
                color: "#c4b5fd",
                letterSpacing: 6,
              }}
            >
              {roomCode}
            </p>
            <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 11 }}>
              Share kode ini ke teman setim kamu
            </p>
          </div>
          <p style={{ color: "#94a3b8", fontSize: 13, marginBottom: 12 }}>
            ⚙️ Pilih battle spell musuh tiap role:
          </p>
          {ROLES.map((role) => (
            <div
              key={role.id}
              style={{
                background: "rgba(255,255,255,0.05)",
                borderRadius: 12,
                padding: "10px 14px",
                marginBottom: 8,
                border: `1px solid ${role.color}33`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <span>{role.icon}</span>
                <span
                  style={{ color: role.color, fontWeight: 700, fontSize: 14 }}
                >
                  {role.name}
                </span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {SPELLS.map((spell) => (
                  <button
                    key={spell.id}
                    onClick={() =>
                      setSpellAssign((p) => ({ ...p, [role.id]: spell.id }))
                    }
                    style={{
                      padding: "3px 9px",
                      borderRadius: 20,
                      fontSize: 11,
                      cursor: "pointer",
                      border:
                        spellAssign[role.id] === spell.id
                          ? `2px solid ${role.color}`
                          : "1px solid #334155",
                      background:
                        spellAssign[role.id] === spell.id
                          ? `${role.color}22`
                          : "transparent",
                      color:
                        spellAssign[role.id] === spell.id
                          ? role.color
                          : "#64748b",
                      fontWeight: spellAssign[role.id] === spell.id ? 700 : 400,
                    }}
                  >
                    {spell.icon} {spell.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button
            onClick={handleStartGame}
            style={{
              ...S.btn,
              background: "linear-gradient(135deg,#7c3aed,#4f46e5)",
              marginTop: 8,
            }}
          >
            🎮 Mulai Game!
          </button>
        </div>
      </div>
    );

  // ── GAME ──────────────────────────────────────────────────────────────────
  return (
    <div style={S.bg}>
      <div style={S.wrap}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: "#c4b5fd" }}>
                ⚔️ Room: <span style={{ letterSpacing: 3 }}>{roomCode}</span>
              </span>
              <span
                style={{
                  fontSize: 10,
                  padding: "2px 8px",
                  borderRadius: 10,
                  background: connected ? "#14532d" : "#7f1d1d",
                  color: connected ? "#4ade80" : "#f87171",
                  border: `1px solid ${connected ? "#4ade80" : "#f87171"}44`,
                }}
              >
                {connected ? "🟢 LIVE" : "🔴 Offline"}
              </span>
            </div>
            <p style={{ margin: 0, color: "#64748b", fontSize: 11 }}>
              👤 {playerName || "Anonim"}
            </p>
          </div>
          <button
            onClick={() => {
              setScreen("home");
              setRoomCode("");
            }}
            style={{ ...S.back, margin: 0 }}
          >
            🚪 Keluar
          </button>
        </div>

        {ROLES.map((role) => {
          const spellId =
            roomData?.timers?.[role.id]?.spell || spellAssign[role.id];
          const spell = SPELLS.find((s) => s.id === spellId);
          const onCD = isOnCD(role.id);
          const rem = getRemaining(role.id);
          const prog = getProgress(role.id);
          const by = roomData?.timers?.[role.id]?.by;
          const wasUsed = roomData?.timers?.[role.id]?.by !== undefined;

          return (
            <div
              key={role.id}
              style={{
                background: onCD
                  ? "rgba(239,68,68,0.06)"
                  : "rgba(255,255,255,0.07)",
                borderRadius: 14,
                padding: "11px 14px",
                marginBottom: 9,
                border: `1px solid ${onCD ? "#ef444455" : role.color + "44"}`,
                position: "relative",
                overflow: "hidden",
              }}
            >
              {onCD && (
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    height: "100%",
                    width: `${prog}%`,
                    background: "rgba(239,68,68,0.07)",
                    transition: "width 1s linear",
                    zIndex: 0,
                  }}
                />
              )}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  position: "relative",
                  zIndex: 1,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      marginBottom: 3,
                    }}
                  >
                    <span style={{ fontSize: 16 }}>{role.icon}</span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: role.color,
                        fontSize: 13,
                      }}
                    >
                      {role.name}
                    </span>
                    {onCD && by && (
                      <span
                        style={{
                          fontSize: 10,
                          color: "#64748b",
                          background: "#1e293b",
                          padding: "1px 6px",
                          borderRadius: 8,
                        }}
                      >
                        by {by}
                      </span>
                    )}
                  </div>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 5 }}
                  >
                    <span style={{ fontSize: 14 }}>{spell?.icon}</span>
                    <span style={{ color: "#cbd5e1", fontSize: 12 }}>
                      {spell?.name}
                    </span>
                    <span
                      style={{
                        color: "#475569",
                        fontSize: 11,
                        background: "#1e293b",
                        padding: "1px 7px",
                        borderRadius: 8,
                      }}
                    >
                      {spell?.cd}s
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    gap: 5,
                  }}
                >
                  {onCD ? (
                    <>
                      <div
                        style={{
                          fontSize: 22,
                          fontWeight: 900,
                          fontVariantNumeric: "tabular-nums",
                          minWidth: 56,
                          textAlign: "right",
                          color:
                            prog > 60
                              ? "#ef4444"
                              : prog > 30
                                ? "#f59e0b"
                                : "#4ade80",
                        }}
                      >
                        {fmtTime(rem)}
                      </div>
                      <button
                        onClick={() => resetSpell(role.id)}
                        style={{
                          background: "rgba(255,255,255,0.08)",
                          border: "1px solid #475569",
                          color: "#94a3b8",
                          borderRadius: 7,
                          padding: "3px 9px",
                          fontSize: 11,
                          cursor: "pointer",
                        }}
                      >
                        ✕ Reset
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => triggerSpell(role.id)}
                      style={{
                        background: `linear-gradient(135deg, ${role.color}cc, ${role.color}88)`,
                        border: "none",
                        color: "#0f172a",
                        borderRadius: 10,
                        padding: "9px 16px",
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: "pointer",
                        boxShadow: `0 0 10px ${role.color}44`,
                      }}
                    >
                      ▶ PAKAI
                    </button>
                  )}
                </div>
              </div>
              {!onCD && wasUsed && by && (
                <div
                  style={{
                    position: "absolute",
                    top: 7,
                    right: 80,
                    background: "#14532d",
                    border: "1px solid #4ade80",
                    color: "#4ade80",
                    fontSize: 10,
                    padding: "1px 7px",
                    borderRadius: 8,
                    fontWeight: 700,
                    zIndex: 2,
                  }}
                >
                  ✅ READY
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const S = {
  bg: {
    minHeight: "100vh",
    background: "linear-gradient(135deg,#0f172a,#1e1b4b)",
    color: "white",
    fontFamily: "'Segoe UI',sans-serif",
    padding: 16,
  },
  wrap: { maxWidth: 480, margin: "0 auto" },
  btn: {
    width: "100%",
    padding: 13,
    borderRadius: 12,
    color: "white",
    fontWeight: 700,
    fontSize: 15,
    border: "none",
    cursor: "pointer",
    display: "block",
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 10,
    background: "rgba(255,255,255,0.07)",
    border: "1px solid #334155",
    color: "white",
    fontSize: 15,
    outline: "none",
    marginBottom: 14,
    boxSizing: "border-box",
  },
  back: {
    background: "rgba(255,255,255,0.07)",
    border: "1px solid #334155",
    color: "#94a3b8",
    borderRadius: 8,
    padding: "6px 12px",
    fontSize: 12,
    cursor: "pointer",
    marginBottom: 16,
    display: "inline-block",
  },
};
