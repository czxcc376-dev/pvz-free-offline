// 解析打包产物，定位卡片与技能相关的符号
const fs = require('fs');
const acorn = require('acorn');

const file = process.argv[2] || 'index.mjs';
const src = fs.readFileSync(file, 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' });

const symbols = [];

function addSymbol(name, node) {
  if (!name || !node) return;
  symbols.push({
    name,
    start: node.start,
    end: node.end,
    size: node.end - node.start,
    text: src.slice(node.start, node.end),
  });
}

for (const node of ast.body) {
  if (node.type === 'FunctionDeclaration' && node.id) {
    addSymbol(node.id.name, node);
  } else if (node.type === 'VariableDeclaration') {
    for (const decl of node.declarations) {
      if (decl.id && decl.id.type === 'Identifier' && decl.init) {
        addSymbol(decl.id.name, decl.init);
      }
    }
  } else if (node.type === 'ClassDeclaration' && node.id) {
    addSymbol(node.id.name, node);
  } else if (node.type === 'ExportNamedDeclaration' && node.declaration) {
    const d = node.declaration;
    if (d.type === 'FunctionDeclaration' && d.id) addSymbol(d.id.name, d);
    if (d.type === 'VariableDeclaration') {
      for (const decl of d.declarations) {
        if (decl.id && decl.id.type === 'Identifier' && decl.init) addSymbol(decl.id.name, decl.init);
      }
    }
  }
}

const KEYWORDS = ['schema_version', 'sun_cost', 'plant_cooldown', 'ability', 'attack_interval'];

function score(text) {
  return KEYWORDS.reduce((acc, k) => acc + (text.includes(k) ? 1 : 0), 0);
}

const candidates = symbols
  .map((s) => ({ ...s, score: score(s.text) }))
  .filter((s) => s.score >= 2)
  .sort((a, b) => a.size - b.size);

console.log('=== 候选符号（含 2 个以上关键词）===');
for (const c of candidates.slice(0, 40)) {
  console.log(String(c.size).padStart(7), c.name.padEnd(6), 'score=' + c.score);
}

const keys = new Set();
const re = /["'`]([a-z0-9:_-]*(?:draw-and-grow|card|toy)[a-z0-9:_-]*)["'`]/gi;
let m;
while ((m = re.exec(src))) {
  if (m[1].length < 60) keys.add(m[1]);
}
console.log('\n=== 疑似存储键 ===');
console.log([...keys].slice(0, 25).join('\n'));
