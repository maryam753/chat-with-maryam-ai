import { useState, useRef, useEffect } from "react";
import "./App.css";

const API_URL = "http://127.0.0.1:8000/chat";
const JD_MATCH_URL = "http://127.0.0.1:8000/match-jd";

const NAV_ITEMS = [
  { icon: "💬", label: "Chat", prompt: null },
  { icon: "👤", label: "About Me", prompt: "Tell me about yourself" },
  { icon: "📁", label: "Projects", prompt: "Show me your projects" },
];

const STARTER_PROMPTS = [
  "Tell me about yourself",
  "What are your skills?",
  "Show me your projects",
];

const FOLLOWUP_PROMPTS = [
  "What technologies do you use?",
  "Show me your latest project",
  "How can we work together?",
];

const TECH_STACK = [
  "Python",
  "Laravel",
  "PHP",
  "React",
  "Flask",
  "MySQL",
  "REST APIs",
  "FastAPI",
];

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showJdModal, setShowJdModal] = useState(false);
  const [jdText, setJdText] = useState("");
  const [activeNav, setActiveNav] = useState(0);

  const bottomRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
  }, [input]);

  function timeNow() {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  async function sendMessage(text) {
    const question = (text ?? input).trim();
    if (!question || loading) return;

    setMessages((prev) => [
      ...prev,
      { role: "user", text: question, time: timeNow() },
    ]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await response.json();
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: data.answer, time: timeNow() },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: "Connection error — is the backend running?",
          time: timeNow(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  function handleNavClick(item, index) {
    setActiveNav(index);

    if (item.label === "Chat") {
      setMessages([]);
      return;
    }

    if (item.prompt) {
      sendMessage(item.prompt);
    }
  }

  function renderFormatted(text) {
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const withBold = escaped.replace(
      /\*\*(.+?)\*\*/g,
      "<strong>$1</strong>"
    );
    return { __html: withBold };
  }

  function downloadConversation() {
    if (messages.length === 0) return;
    const lines = messages.map(
      (m) => `${m.role === "ai" ? "Maryam's AI" : "Recruiter"}: ${m.text}`
    );
    const blob = new Blob([lines.join("\n\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "conversation-with-maryams-ai.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function submitJobDescription() {
    const jd = jdText.trim();
    if (!jd) return;
    setShowJdModal(false);
    setJdText("");

    setMessages((prev) => [
      ...prev,
      {
        role: "user",
        text: "Please match my profile against this job description.",
        time: timeNow(),
      },
    ]);
    setLoading(true);

    try {
      const response = await fetch(JD_MATCH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_description: jd }),
      });
      const data = await response.json();
      setMessages((prev) => [
        ...prev,
        { role: "ai", type: "jd-result", data, time: timeNow() },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: "Connection error — is the backend running?",
          time: timeNow(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  const isEmpty = messages.length === 0;

  return (
    <div className="portfolio-shell">
      {/* ---------- Left Sidebar ---------- */}
      <aside className="nav-sidebar">
        <div className="brand">
          <div className="brand-mark">M</div>
          <div>
            <div className="brand-name">Maryam's AI</div>
            <div className="brand-sub">AI Assistant Portfolio</div>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item, i) => (
            <div
              key={i}
              className={`nav-item ${i === activeNav ? "active" : ""}`}
              onClick={() => handleNavClick(item, i)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </div>
          ))}
        </nav>

        <button
          className="jd-shortcut-btn"
          onClick={() => setShowJdModal(true)}
        >
          📋 Match a Job Description
        </button>

        <a className="resume-btn" href="Maryam_Arif_Resume (1).pdf" download>
          ⬇ Download Resume
        </a>

        <div className="sidebar-bottom">
          <div className="connect-label">Let's Connect</div>
          <div className="social-row">
            <a
              className="social-circle"
              href="https://github.com/maryam753"
              target="_blank"
              rel="noreferrer"
            >
              ⌥
            </a>
            <a
              className="social-circle"
              href="https://www.linkedin.com/in/maryamarif1998/"
              target="_blank"
              rel="noreferrer"
            >
              in
            </a>
            <a
              className="social-circle"
              href="mailto:maryemarif89@gmail.com"
            >
              ✉
            </a>
          </div>
          <div className="copyright">© 2026 Maryam's AI</div>
        </div>
      </aside>

      {/* ---------- Center Column ---------- */}
      <main className="center-col">
        {isEmpty && (
          <div className="hero">
            <h1>
              Hello, I'm <span className="accent-text">Maryam</span>{" "}
              <span className="wave-emoji">👋</span>
            </h1>
            <p className="hero-role">
              Backend Developer &nbsp;|&nbsp; AI Automation Engineer
            </p>
            <p className="hero-desc">
              Welcome to my AI Assistant Portfolio. Ask me anything about my
              skills, projects, experience, or fit for a role — I'll answer
              honestly using only what Maryam has told me.
            </p>
            <div className="pill-row">
              {STARTER_PROMPTS.map((p, i) => (
                <button
                  key={i}
                  className="pill-btn"
                  onClick={() => sendMessage(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="chat-panel">
          <div className="chat-scroll" ref={scrollContainerRef}>
            {messages.map((msg, i) => (
              <div key={i} className={`msg-block ${msg.role}`}>
                {msg.role === "ai" && <div className="msg-avatar ai">🤖</div>}
                <div className="msg-bubble-wrap">
                  {msg.type === "jd-result" ? (
                    <div className="jd-result-card">
                      <div
                        className={`jd-verdict ${
                          msg.data.is_suitable ? "good" : "bad"
                        }`}
                      >
                        {msg.data.is_suitable
                          ? "✅ Good Fit"
                          : "❌ Not a Strong Fit"}
                      </div>
                      <p className="jd-summary">{msg.data.fit_summary}</p>

                      {msg.data.matching_skills?.length > 0 && (
                        <div className="jd-section">
                          <div className="jd-section-title">
                            Matching Skills
                          </div>
                          <div className="jd-tag-row">
                            {msg.data.matching_skills.map((s, idx) => (
                              <span key={idx} className="jd-tag good">
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {msg.data.missing_skills?.length > 0 && (
                        <div className="jd-section">
                          <div className="jd-section-title">
                            Missing Skills
                          </div>
                          <div className="jd-tag-row">
                            {msg.data.missing_skills.map((s, idx) => (
                              <span key={idx} className="jd-tag bad">
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {msg.data.strengths?.length > 0 && (
                        <div className="jd-section">
                          <div className="jd-section-title">Strengths</div>
                          <ul className="jd-list">
                            {msg.data.strengths.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="jd-recommendation">
                        <strong>
                          {msg.data.should_interview
                            ? "👍 Recommend interviewing"
                            : "👎 Not recommended for this role"}
                        </strong>
                        <p>{msg.data.recommendation}</p>
                      </div>
                    </div>
                  ) : msg.role === "ai" ? (
                    <div
                      className="msg-bubble"
                      dangerouslySetInnerHTML={renderFormatted(msg.text)}
                    />
                  ) : (
                    <div className="msg-bubble">{msg.text}</div>
                  )}
                  <div className="msg-time">{msg.time}</div>
                </div>
                {msg.role === "user" && (
                  <div className="msg-avatar user">🧑</div>
                )}
              </div>
            ))}

            {loading && (
              <div className="msg-block ai">
                <div className="msg-avatar ai">🤖</div>
                <div className="msg-bubble-wrap">
                  <div className="msg-bubble typing">
                    <span className="dot" />
                    <span className="dot" />
                    <span className="dot" />
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} style={{ display: "none" }} />
          </div>

          {!isEmpty && (
            <div className="pill-row secondary">
              {FOLLOWUP_PROMPTS.map((p, i) => (
                <button
                  key={i}
                  className="pill-btn small"
                  onClick={() => sendMessage(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          <div className="input-row">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              placeholder="Type your message..."
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              className="send-circle"
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
            >
              ➤
            </button>
          </div>
          <div className="powered-by">I'm powered by AI ✨</div>
        </div>
      </main>

      {/* ---------- Right Profile Card ---------- */}
      <aside className="profile-col">
        <div className="profile-card">
          <div className="profile-avatar-ring">
  <img className="profile-avatar" src="/my_profile.png" alt="Maryam Arif" />
  <span className="status-dot" />
</div>
          <div className="profile-name">Maryam Arif</div>
          <div className="profile-role">
            Backend Developer &amp; AI Automation Dev
          </div>
          <div className="profile-loc">📍 Punjab, Pakistan</div>
        </div>

        <div className="card-box">
          <div className="card-title">Tech Stack</div>
          <div className="stack-grid">
            {TECH_STACK.map((t, i) => (
              <span key={i} className="stack-tag">
                {t}
              </span>
            ))}
          </div>
          <button
            className="explore-btn"
            onClick={() => sendMessage("What are your strongest skills?")}
          >
            Explore All Skills →
          </button>
        </div>

        <div className="card-box cta-box">
          <div className="card-title">Let's Build Something</div>
          <p>
            Have a project in mind, or want to collaborate? Let's connect.
          </p>
          <button
            className="contact-btn"
            onClick={() => downloadConversation()}
            disabled={messages.length === 0}
          >
            ⬇ Download this Chat
          </button>
          <a className="contact-btn outline" href="mailto:maryemarif89@gmail.com">
            ✉ Contact Me
          </a>
        </div>
      </aside>

      {/* ---------- JD Modal ---------- */}
      {showJdModal && (
        <div className="modal-overlay" onClick={() => setShowJdModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2>Paste a Job Description</h2>
            <p>
              I'll check it against Maryam's profile and tell you if she's a
              fit, what's missing, and her strengths for the role.
            </p>
            <textarea
              className="jd-textarea"
              rows={8}
              placeholder="Paste the job description here..."
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
            />
            <div className="modal-actions">
              <button
                className="modal-btn secondary"
                onClick={() => setShowJdModal(false)}
              >
                Cancel
              </button>
              <button
                className="modal-btn primary"
                onClick={submitJobDescription}
                disabled={!jdText.trim()}
              >
                Analyze Fit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;