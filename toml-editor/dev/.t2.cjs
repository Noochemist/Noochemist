const fs = require('fs');
const path = require('path');
const { parse, stringify } = require('/tmp/jtoml-check/node_modules/smol-toml/dist/index.cjs');
const out = [];
// control: JSON.stringify of a plain array MUST contain commas
out.push('jsonArr=' + JSON.stringify(['a', 'b', 'c']));
out.push('jsonHasComma=' + JSON.stringify(['a', 'b', 'c']).includes(','));
const raw = stringify({ __V: ['weibo', 'qq', 'x'] });
out.push('raw=' + raw);
out.push('rawHasComma=' + raw.includes(','));
const rawjoin = raw.split('\n')[0];
out.push('raw0=' + rawjoin);
out.push('rawPipe=' + rawjoin.split(' ').join('|'));
// reparse round trip
const back = parse(raw).__V;
out.push('back=[ ' + [].join.call(back, ',') + ' ] len=' + back.length);
fs.writeFileSync(path.join(__dirname, '.t2.out'), out.join('\n') + '\nEND', 'utf8');
console.log('OK');