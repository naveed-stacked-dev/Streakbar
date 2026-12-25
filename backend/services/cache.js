const Redis = require("ioredis");
const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1 })
  : null;
if (process.env.NODE_ENV === "production" && !redis)
  throw Error("REDIS_URL required in production");
const memory = new Map();
async function set(key, value, seconds) {
  if (redis) return redis.set(key, value, "EX", seconds);
  memory.set(key, { value, until: Date.now() + seconds * 1000 });
}
async function get(key) {
  if (redis) return redis.get(key);
  const row = memory.get(key);
  return row && row.until > Date.now() ? row.value : null;
}
async function increment(key, seconds) {
  if (redis)
    return redis.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
      1,
      key,
      seconds,
    );
  const row = memory.get(key);
  if (!row || row.until <= Date.now()) {
    await set(key, 1, seconds);
    return 1;
  }
  return ++row.value;
}
setInterval(() => {
  for (const [k, v] of memory) if (v.until < Date.now()) memory.delete(k);
}, 60000).unref();
module.exports = { get, set, increment, redis };
