// From the repository root after installing pngjs and pixelmatch as dev dependencies
// node studyos-reference/tools/compare.cjs artifacts/actual artifacts/diff
const fs = require('node:fs')
const path = require('node:path')
const { PNG } = require('pngjs')
const moduleValue = require('pixelmatch')
const match = moduleValue.default || moduleValue
const baseline = path.resolve(__dirname, '../screens')
const actual = path.resolve(process.argv[2] || 'artifacts/actual')
const output = path.resolve(process.argv[3] || 'artifacts/diff')
if (actual === baseline || output === baseline || actual === output) throw new Error('Use three distinct directories')
fs.mkdirSync(output, {recursive:true})
const files = fs.readdirSync(baseline).filter(s=>/^0[1-6]-.+-(Light|Dark)\.png$/.test(s)).sort()
if(files.length !== 12) throw new Error('Expected 12 reference screens')
const results = []
for (const file of files) {
  const entry = {file}
  results.push(entry)
  try {
    const a = PNG.sync.read(fs.readFileSync(path.join(baseline,file)))
    const b = PNG.sync.read(fs.readFileSync(path.join(actual,file)))
    if (a.width!==2880 || a.height!==1920 || b.width!==a.width || b.height!==a.height) throw new Error('Use 1440 x 960 CSS pixels at DPR 2, uncropped')
    const diff = new PNG({width:a.width,height:a.height})
    const pixels = match(a.data,b.data,diff.data,a.width,a.height,{threshold:0.1, includeAA:false, alpha:0.32})
    const fraction = pixels/(a.width*a.height)
    Object.assign(entry,{pixels,percent:+(100*fraction).toFixed(5),withinTolerance:fraction<=0.005})
    const target = path.join(output,file.replace(/\.png$/,'.diff.png'))
    fs.writeFileSync(target,PNG.sync.write(diff))
  } catch (e) {
    Object.assign(entry,{error:e.message,withinTolerance:false})
  }
}
fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(results,null,2)+'\n')
console.table(results)
if(results.some(v=>!v.withinTolerance)) process.exitCode = 1
