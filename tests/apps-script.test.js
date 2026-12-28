const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', tenths: 164, falls: 2 };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', tenths: 164, falls: 2 });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard', tenths: 1, falls: 0 }));
    assert.ok(sandbox.validateSubmission_({ ...valid, tenths: 864000, falls: 10000 }));
});

test('validateSubmission_ rejects bad modes, tenths and falls', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined },
        { tenths: 0 }, { tenths: -1 }, { tenths: 864001 }, { tenths: 12.5 }, { tenths: '164' }, { tenths: undefined },
        { falls: -1 }, { falls: 10001 }, { falls: 1.5 }, { falls: '2' }, { falls: undefined }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by tenths asc, falls asc, newest first, per mode, keeps 20', () => {
    const row = (timestamp, name, mode, tenths, falls) => [timestamp, name, mode, tenths, falls];
    const rows = [row(1, 'a', 'normal', 500, 0), row(2, 'b', 'normal', 200, 5),
        row(3, 'c', 'normal', 200, 1), row(4, 'd', 'normal', 200, 1),
        row(5, 'h', 'hard', 300, 0), row(6, 'x', 'easy', 100, 0),
        row(7, 'y', 'normal', 0, 0), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['d', 'c', 'b', 'a', 'h']);
    assert.equal(result[0].tenths, 200);
    assert.equal(result[0].falls, 1);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', 100 + i, 0));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p0', 'fastest first');
});
