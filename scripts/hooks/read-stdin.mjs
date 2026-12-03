/** Reads STDIN fully, giving up after `ms` milliseconds. Never rejects. */
export function readStdin(ms = 3000) {
  return new Promise((resolve) => {
    let data = '';
    const done = () => {
      clearTimeout(timer);
      resolve(data);
    };
    const timer = setTimeout(() => {
      process.stdin.destroy();
      done();
    }, ms);
    try {
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        data += chunk;
      });
      process.stdin.on('end', done);
      process.stdin.on('error', done);
    } catch {
      done();
    }
  });
}