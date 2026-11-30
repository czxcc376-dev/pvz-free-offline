// 打印指定符号的源码
const fs = require('fs');
const acorn = require('acorn');

const file = process.argv[2];
const wanted = process.argv.slice(3);
const src = fs.readFileSync(file, 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' });

function emit(name, node) {
  console.log(`\n===== ${name} (${node.end - node.start} bytes) =====`);
  console.log(src.slice(node.start, node.end));
}

for (const node of ast.body) {
  if (node.type === 'FunctionDeclaration' && node.id && wanted.includes(node.id.name)) {
    emit(node.id.name, node);
  } else if (node.type === 'VariableDeclaration') {
    for (const decl of node.declarations) {
      if (decl.id && decl.id.type === 'Identifier' && wanted.includes(decl.id.name) && decl.init) {
        emit(decl.id.name, decl.init);
      }
    }
  } else if (node.type === 'ClassDeclaration' && node.id && wanted.includes(node.id.name)) {
    emit(node.id.name, node);
  }
}
