#!/usr/bin/env node
/* Review captures; see README.md for Windows/WSL commands, groups and manifest semantics.
 * Example in WSL: OUT=../polish/cov-shots GROUPS=reader THEMES=light node tests/e2e/polish-shots.js
 * Legacy frames retain 390x844 @2x with no isMobile/hasTouch changes. New sideways frames: 844x390.
 */
'use strict';
require('./polish-shared').run().then((r) => { process.exitCode = r.toolingFailed ? 1 : 0; }).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
