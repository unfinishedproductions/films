/** for long work in the page: lets the browser breathe when 30 ms have gone by since it last could. `await moment()` inside loops. A file of its own, so that a browser with half of the old files still finds it */
let rested = 0;
export async function moment(ms = 30) { if (performance.now() - rested < ms) return; await new Promise(r => setTimeout(r)); rested = performance.now(); }
