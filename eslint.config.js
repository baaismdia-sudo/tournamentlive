export default [
  { ignores: ["dist/**","node_modules/**","**/*.d.ts","**/*.ts","**/*.tsx","supabase/**","scripts/**"] },
  { files:["**/*.js","**/*.mjs"], languageOptions:{ecmaVersion:"latest",sourceType:"module"},rules:{"no-unreachable":"error","no-dupe-keys":"error","no-duplicate-case":"error","no-constant-condition":"error"} },
];
