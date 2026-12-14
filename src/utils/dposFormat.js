// DPOS answer format (Sunny's rule, 2026-12-14):
//
//   gedit A5Q1.c
//   <the complete program to type, nothing missing>
//   gcc A5Q1.c -o A5Q1 -pthread && ./A5Q1
//
// Shell scripts:
//   gedit script.sh
//   <the complete script>
//   chmod +x script.sh && ./script.sh
//
// This applies ONLY to DPOS questions answered in C or Bash. Every
// other answer (Java, Python, plain C, ...) keeps the exact old
// code-only format — "purana kuch bhi change nahi hona chahiye".
//
// The command lines are added HERE, server-side, after the model's
// program has been cleaned and validated as pure code. That keeps
// the cleaner/validator/cache working on real code only, and makes
// the three-part shape deterministic: the model can never forget a
// command, and a model that writes its own command lines has them
// stripped and replaced with the canonical ones (never duplicated).

const { isDposTopic, isShellTopic } = require("./langDetect");

// A question gets the DPOS format only when it is a DPOS/shell topic
// AND it is being answered in C or Bash. An explicit other language
// ("producer consumer in java") stays exactly as before.
function isDposQuestion(prompt, language) {
  if (language === "c") return isDposTopic(prompt);
  if (language === "bash") return isDposTopic(prompt) || isShellTopic(prompt);
  return false;
}

const FILLER_WORDS = new Set([
  "write", "a", "an", "the", "program", "programme", "to", "in", "code",
  "for", "wap", "please", "using", "of", "on", "that", "which", "is",
  "implement", "create", "generate", "build", "develop", "make",
  "dpos", "dps", "shell", "script", "scripting", "bash", "problem",
  "c", "check", "whether",
]);

function deriveBaseName(prompt, language) {
  const words = (prompt || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !FILLER_WORDS.has(w));
  const name = words
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
  if (!name) return language === "bash" ? "Script" : "Program";
  return /^\d/.test(name) ? "Program" + name : name;
}

function isSafeFilename(name, language) {
  const ext = language === "bash" ? ".sh" : ".c";
  return (
    typeof name === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) &&
    name.toLowerCase().endsWith(ext)
  );
}

// Filename for the commands: the user's filename wins, then a
// filename named in the question ("A5Q1.c"), then a name derived
// from the problem ("ProducerConsumer.c").
function resolveDposFilename(prompt, language, userFilename) {
  const ext = language === "bash" ? ".sh" : ".c";
  if (userFilename) {
    const base = String(userFilename).split(/[\\/]/).pop();
    if (isSafeFilename(base, language)) return base;
  }
  const named = (prompt || "").match(
    new RegExp(`\\b([A-Za-z0-9][A-Za-z0-9._-]*\\${ext})\\b`)
  );
  if (named && isSafeFilename(named[1], language)) return named[1];
  return deriveBaseName(prompt, language) + ext;
}

function openCommand(filename) {
  return `gedit ${filename}`;
}

function runCommand(filename, language) {
  if (language === "bash") {
    return `chmod +x ${filename} && ./${filename}`;
  }
  const base = filename.replace(/\.c$/i, "");
  return `gcc ${filename} -o ${base} -pthread && ./${base}`;
}

// If the model wrote its own gedit / compile-run lines around the
// program, remove them so validation sees pure code and the
// canonical commands are added exactly once.
function stripDposCommands(code, language) {
  if (!code || typeof code !== "string") return code;
  const lines = code.trim().split("\n");
  while (
    lines.length &&
    /^\s*(gedit|nano|vim|vi|code)\s+\S+\.(c|sh)\s*$/.test(lines[0])
  ) {
    lines.shift();
  }
  while (lines.length && lines[0].trim() === "") lines.shift();
  while (
    lines.length &&
    (/^\s*gcc\s+.+&&\s*\.\/\S+\s*$/.test(lines[lines.length - 1]) ||
      /^\s*chmod\s+\+x\s+\S+\s*&&\s*\.\/\S+\s*$/.test(lines[lines.length - 1]))
  ) {
    lines.pop();
  }
  while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
  return lines.join("\n").trim();
}

// Wrap a validated program in the three-part DPOS shape. Non-DPOS
// answers are returned byte-identical.
function wrapDposAnswer(code, prompt, language, userFilename) {
  if (!isDposQuestion(prompt, language)) return code;
  const filename = resolveDposFilename(prompt, language, userFilename);
  const program = stripDposCommands(code, language);
  return [
    openCommand(filename),
    program,
    runCommand(filename, language),
  ].join("\n");
}

module.exports = {
  isDposQuestion,
  resolveDposFilename,
  stripDposCommands,
  wrapDposAnswer,
};
