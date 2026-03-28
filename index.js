#!/usr/bin/env node

const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(2);

const watchMode = args.includes('--watch');
const inputDir =
	args.find((a) => !a.startsWith('--') && a !== undefined) || 'assets';

const cacheFile = path.join(__dirname, '.minify-cache.json');

function loadCache() {
	if (!fs.existsSync(cacheFile)) return {};
	return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
}

function saveCache(cache) {
	fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
}

function hashFile(filePath) {
	const content = fs.readFileSync(filePath);
	return crypto.createHash('md5').update(content).digest('hex');
}

function walk(dir) {
	let results = [];
	fs.readdirSync(dir).forEach((file) => {
		const fullPath = path.join(dir, file);
		const stat = fs.statSync(fullPath);

		if (stat.isDirectory()) {
			results = results.concat(walk(fullPath));
		} else {
			results.push(fullPath);
		}
	});
	return results;
}

function shouldSkip(file) {
	return file.includes('.min.');
}

function getOutFile(file) {
	const ext = path.extname(file);
	const base = path.basename(file, ext);
	const dir = path.dirname(file);

	return path.join(dir, base + '.min' + ext);
}

function build(file, cache) {
	if (shouldSkip(file)) return;

	const ext = path.extname(file);
	if (ext !== '.js' && ext !== '.css') return;

	const outFile = getOutFile(file);

	const fileHash = hashFile(file);
	const cachedHash = cache[file];

	// ✅ Skip unchanged files
	if (cachedHash === fileHash && fs.existsSync(outFile)) {
		return;
	}

	esbuild.buildSync({
		entryPoints: [file],
		minify: true,
		bundle: false,
		logLevel: 'info',
		outfile: outFile
	});

	cache[file] = fileHash;
}

function run() {
	const cache = loadCache();
	const files = walk(inputDir);

	files.forEach((file) => build(file, cache));

	saveCache(cache);

	console.log(`✔ Processed ${files.length} files in ${inputDir}`);
}

run();

/**
 * 👀 Watch mode (cross-platform polling)
 */
if (watchMode) {
	console.log('👀 Watching for changes...');

	let lastRun = Date.now();

	setInterval(() => {
		if (Date.now() - lastRun < 1500) return;

		run();
		lastRun = Date.now();
	}, 1500);
}
