const DB = require("../src/DB.js");
const FF = require("./FF.js");
const util = require("./util.js");

class JobQueue {
  constructor() {
    this.jobs = [];
    this.currentJob = null;
    this.numberOfVideosToExecute = 1;
    this.resumeJobs()
  }
  resumeJobs() {
    DB.update()
    DB.videos.forEach((video) => {
      for (const [key, value] of Object.entries(video.resizes)) {
        if (value["processing"] === true) {
          console.log("resumed",key);
          
          const [width, height] = key.split("x");
          this.enqueue({
            type: "resize",
            videoId: video.videoId,
            width,
            height
          })
        }
      }
    })
  }
  enqueue(job) {
    this.jobs.push(job);
    this.executeNext();
  }
  dequeue() {
    return this.jobs.shift()
  }
  executeNext() {
    if (this.currentJob) return
    while (this.numberOfVideosToExecute !== 0) {
      this.currentJob = this.dequeue()
      if (!this.currentJob) return;
      this.execute(this.currentJob);
      this.numberOfVideosToExecute--
    }
  }
  async execute(job) {
    if (job.type === "resize") {
      DB.update();
      const { videoId, width, height } = job;
      const video = DB.videos.find((video) => video.videoId === videoId);
      const originalVideoPath = `./storage/${video.videoId}/original.${video.extension}`;
      const targetVideoPath = `./storage/${video.videoId}/${width}x${height}.${video.extension}`;
      try {
        await FF.resize(originalVideoPath, targetVideoPath, width, height);
        DB.update();
        const video = DB.videos.find((video) => video.videoId === videoId);
        video.resizes[`${width}x${height}`].processing = false;
        DB.save();
        console.log(`Done resizing number of jobs remaining ${this.jobs.length}`);
      } catch (error) {
        console.log(error);
        util.deleteFile(targetVideoPath)
      }
    }
    this.currentJob = null;
    this.numberOfVideosToExecute++;
    this.executeNext()
  }
}

module.exports = JobQueue