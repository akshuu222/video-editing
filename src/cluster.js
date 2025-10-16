const cluster = require("node:cluster");


if (cluster.isPrimary) {
  const coreCount = require("node:os").availableParallelism();
  const JobQueue = require("../lib/JobQueue.js");
  const jobs = new JobQueue();
  for (let i = 0; i < coreCount; i++) {
    cluster.fork();
  }
  cluster.on("message", (worker, message) => {
    if (message.messageType === "new-resize") {
      const { videoId, width, height } = message.data;
      jobs.enqueue({
        type: "resize",
        videoId,
        width,
        height
      })
    }
  });
  cluster.on("exit",(worker,code,signal)=>{
    console.log(`Worker ${worker.pid} died (${signal} | ${code}). Restarting...`);
    cluster.fork();
  })
} else {
  require("./index.js");
}


