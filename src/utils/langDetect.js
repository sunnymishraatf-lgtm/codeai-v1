const EXTENSION_MAP = {
  ".java": "java",
  ".py": "python",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".c": "c",
  ".js": "javascript",
  ".mjs": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".jsx": "javascript",
  ".go": "go",
  ".rs": "rust",
  ".rb": "ruby",
  ".php": "php",
  ".cs": "csharp",
  ".swift": "swift",
  ".kt": "kotlin",
  ".scala": "scala",
  ".r": "r",
  ".sh": "bash",
  ".bash": "bash",
  ".zsh": "bash",
  ".sql": "sql",
  ".html": "html",
  ".css": "css",
  ".dart": "dart",
  ".lua": "lua",
  ".pl": "perl",
  ".hs": "haskell",
  ".ex": "elixir",
  ".exs": "elixir",
  ".erl": "erlang",
  ".vhd": "vhdl",
  ".vhdl": "vhdl",
};

// Language detection rules.
//
// Ordering and matching style matter here:
// - Symbolic tokens (c++, c#, .cpp, .cs, file extensions) are matched as
//   substrings because they are unambiguous.
// - Word tokens are matched with \b word boundaries. Plain substring
//   matching was a bug: "javascript" contains "java", so every JavaScript
//   prompt was misdetected as Java, and there was no rule at all for
//   plain C, so "binary search in c" fell through to "auto".
// - The plain-C rule runs AFTER cpp and csharp so "c++"/"c#" win first,
//   and \bc\b cannot match inside "c++" (the char after "c" is "+",
//   which is handled by the earlier cpp substring rule anyway).
// DPOS (Design Principles of Operating System; Sunny also writes
// "DPS") topic words. Shared with src/utils/dposFormat.js so language
// detection and the DPOS answer format can never drift apart.
const DPOS_WORDS = [
  "dpos", "dps", "operating system", "os lab",
  "fork", "vfork", "getpid", "getppid", "waitpid",
  "zombie", "orphan process", "zombie process",
  "pthread", "pthreads", "posix thread", "posix threads",
  "semaphore", "semaphores", "mutex",
  "producer consumer", "producer-consumer",
  "reader writer", "readers writers", "reader-writer", "readers-writers",
  "dining philosopher", "dining philosophers",
  "thread synchronization", "process synchronization",
  "critical section", "race condition",
  "cpu scheduling", "process scheduling", "scheduling algorithm",
  "fcfs", "sjf", "srtf", "round robin", "priority scheduling",
  "burst time", "turnaround time",
  "deadlock", "banker's algorithm", "bankers algorithm", "banker algorithm",
  "page replacement", "page fault", "fifo page", "lru", "optimal page",
  "memory allocation", "first fit", "best fit", "worst fit",
  "disk scheduling", "sstf", "c-scan", "c scan", "scan disk", "seek time",
  "system call", "system calls", "signal handling", "file operations",
  "pipe program", "dup2", "exec family",
  "inter process communication", "interprocess communication", "ipc",
  "shared memory", "named pipe", "unix program", "linux program",
];

const SHELL_WORDS = [
  "bash", "shell", "shell script", "shell scripting", "shell program",
  "linux script", "unix script", "linux shell", "unix shell",
  "linux command", "linux commands", "awk", "sed", "grep",
];

const KEYWORD_MAP = [
  { substrings: [".java"], words: ["java"], lang: "java" },
  { substrings: [".py", "django", "flask", "numpy", "pandas"], words: ["python", "python3"], lang: "python" },
  { substrings: ["c++", ".cpp"], words: ["cpp"], lang: "cpp" },
  { substrings: ["c#", ".cs", "dotnet", ".net"], words: ["csharp"], lang: "csharp" },
  { substrings: [".js", "nodejs"], words: ["javascript", "node", "express", "react", "vue", "next"], lang: "javascript" },
  { substrings: [".ts"], words: ["typescript", "angular"], lang: "typescript" },
  { substrings: [".go"], words: ["golang"], lang: "go" },
  { substrings: [".rs", "cargo"], words: ["rust"], lang: "rust" },
  { substrings: [], words: ["sql", "mysql", "postgres", "sqlite", "database query"], lang: "sql" },
  { substrings: [], words: ["html", "css", "webpage", "landing page", "web page"], lang: "html" },
  { substrings: [".sh"], words: SHELL_WORDS, lang: "bash" },
  { substrings: [], words: ["swift", "ios", "xcode"], lang: "swift" },
  { substrings: [], words: ["kotlin", "android"], lang: "kotlin" },
  { substrings: [".rb"], words: ["ruby", "rails"], lang: "ruby" },
  { substrings: [".php"], words: ["php", "laravel"], lang: "php" },
  { substrings: [".vhd"], words: ["vhdl", "fpga", "hdl"], lang: "vhdl" },
  // DPOS (Design Principles of Operating System; Sunny also writes
  // "DPS") topics default to C. This entry sits AFTER every explicit
  // language above, so "producer consumer in java" stays Java and
  // "shell script ..." stays Bash, and BEFORE the generic VHDL hints
  // below, whose bare "process"/"signal" words used to steal prompts
  // like "zombie process program" into VHDL. Bare ambiguous words
  // ("process", "thread", "scan", "priority", "signal") are
  // deliberately NOT listed; only DPOS phrases and unambiguous topic
  // names are.
  { substrings: [], words: DPOS_WORDS, lang: "c" },
  { substrings: [], words: ["entity", "architecture", "signal", "process"], lang: "vhdl" },
  // Plain C LAST among the C family: only reached when c++/c# did not match.
  { substrings: [".c"], words: ["c"], lang: "c" },
];

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectLanguage(prompt, filename) {
  if (filename) {
    const ext = "." + filename.split(".").pop().toLowerCase();
    if (EXTENSION_MAP[ext]) return EXTENSION_MAP[ext];
  }
  const lower = (prompt || "").toLowerCase();
  for (const entry of KEYWORD_MAP) {
    // DPOS + Linux/Unix/script means a Bash script, not C. This sits
    // at the shell entry, after explicit languages above it, so
    // "dpos linux program in java" still stays Java.
    if (
      entry.lang === "bash" &&
      isDposTopic(lower) &&
      /\b(linux|unix|script|terminal)\b/.test(lower)
    ) {
      return "bash";
    }
    if (entry.substrings.some((kw) => lower.includes(kw))) {
      return entry.lang;
    }
    if (
      entry.words.some((kw) =>
        new RegExp(`\\b${escapeRegExp(kw)}\\b`).test(lower)
      )
    ) {
      return entry.lang;
    }
  }
  return "auto";
}

// Normalize an explicit language value (e.g. ?lang=py or "language": "C++")
// to the canonical names used everywhere else in the app.
const LANG_ALIASES = {
  py: "python",
  python3: "python",
  js: "javascript",
  node: "javascript",
  nodejs: "javascript",
  ts: "typescript",
  "c++": "cpp",
  golang: "go",
  rs: "rust",
  "c#": "csharp",
  cs: "csharp",
  sh: "bash",
};

function normalizeLanguage(lang) {
  if (!lang || typeof lang !== "string") return "";
  const cleaned = lang.trim().toLowerCase();
  return LANG_ALIASES[cleaned] || cleaned;
}

function getClassName(filename) {
  if (!filename) return "Main";
  const base = filename.replace(/\.[^.]+$/, "");
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function matchesAnyWord(prompt, words) {
  const lower = (prompt || "").toLowerCase();
  return words.some((kw) =>
    new RegExp(`\\b${escapeRegExp(kw)}\\b`).test(lower)
  );
}

function isDposTopic(prompt) {
  return matchesAnyWord(prompt, DPOS_WORDS);
}

function isShellTopic(prompt) {
  if (matchesAnyWord(prompt, SHELL_WORDS)) return true;
  return (
    isDposTopic(prompt) &&
    /\b(linux|unix|script|terminal)\b/.test((prompt || "").toLowerCase())
  );
}

module.exports = {
  detectLanguage,
  getClassName,
  normalizeLanguage,
  EXTENSION_MAP,
  DPOS_WORDS,
  SHELL_WORDS,
  isDposTopic,
  isShellTopic,
};
