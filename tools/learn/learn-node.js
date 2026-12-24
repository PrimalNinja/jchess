// learn-node.js - runs learn.js under node and writes js/plugins/jchesslearneddata.js.
// node tools/learn/learn-node.js [games] [seed]     (default 60 games, seed 1)
// © 2026 Cyborg Unicorn Pty Ltd

var g_objFs = require('fs');
var g_objPath = require('path');
var g_objVm = require('vm');
var g_fnLog = console.log;
var g_arrFiles = [['..', '..', 'js', 'jchess.js'], ['..', '..', 'js', 'jneuralnetwork.js'], ['..', '..', 'js', 'jchessmethods.js'], ['..', '..', 'js', 'plugins', 'jchessalphabeta.js'], ['..', '..', 'js', 'plugins', 'jchesscollapse.js'], ['..', '..', 'js', 'plugins', 'jchesswave.js'], ['..', '..', 'js', 'plugins', 'jchesslearned.js'], ['learn.js']];
var g_intFile;
var g_strFile;
var g_arrRows;
var g_strOut;

console.log = function() {};
for (g_intFile = 0; g_intFile < g_arrFiles.length; g_intFile++)
{
	g_strFile = g_objPath.join.apply(g_objPath, [__dirname].concat(g_arrFiles[g_intFile]));
	g_objVm.runInThisContext(g_objFs.readFileSync(g_strFile, 'utf8'), { filename: g_strFile });
}
console.log = g_fnLog;

g_arrRows = jchessLearn(function(strLine_a) { console.log(strLine_a); }, parseInt(process.argv[2] || '60', 10), parseInt(process.argv[3] || '1', 10));
g_strOut = jchessLearnedText(g_arrRows);
g_objFs.writeFileSync(g_objPath.join(__dirname, '..', '..', 'js', 'plugins', 'jchesslearneddata.js'), g_strOut);
console.log('written: js/plugins/jchesslearneddata.js');
