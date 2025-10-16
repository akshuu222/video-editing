const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const { pipeline } = require("node:stream/promises");
const util = require("../../lib/util.js");
const DB = require("../DB.js");
const FF = require("../../lib/FF.js");
const JobQueue = require("../../lib/JobQueue.js");
const cluster = require("node:cluster");

let jobs = null;
if (cluster.isPrimary) {
  jobs = new JobQueue();
}

const getVideos = (req, res, handleErr) => {
  DB.update();
  const videos = DB.videos.filter((video) => {
    return video.userId === req.userId
  })
  return res.status(200).json(videos);
}

const FORMATED_SUPPORTED = ["mov", "mp4"];

const uploadVideo = async (req, res, handleErr) => {
  const filename = req.headers.filename;
  const extension = path.extname(filename).substring(1).toLowerCase();
  if (FORMATED_SUPPORTED.findIndex((format) => format === extension) === -1) {
    handleErr({ status: 400, message: `Unsupported format ${extension}, only these formats are allowed ${FORMATED_SUPPORTED}` });
  }
  const name = path.parse(filename).name;
  const videoId = crypto.randomBytes(4).toString("hex");
  try {
    await fs.mkdir(`./storage/${videoId}`);
    const videoPath = `./storage/${videoId}/original.${extension}`;
    const thumbnailPath = `./storage/${videoId}/thumbnail.jpg`;
    const fd = await fs.open(videoPath, "w");
    const writableStream = fd.createWriteStream();
    await pipeline(req, writableStream);
    // make a thumbnail for the video file
    await FF.makeThumbnail(videoPath, thumbnailPath);
    // Get the dimensions
    const dimensions = await FF.getDimensions(videoPath);
    DB.update();
    DB.videos.unshift({
      id: DB.videos.length,
      name,
      videoId,
      extension,
      dimensions,
      userId: req.userId,
      extractedAudio: false,
      resizes: {}
    });
    DB.save();
    res.status(201).json({ status: "success", message: "The was uploaded successfully" })
  } catch (error) {
    // delete the folder
    util.deleteFolder(`./storage/${videoId}`);
    if (error.code !== "ECONNRESET") return handleErr(error)
  }
}

const getVideosAsset = async (req, res, handleErr) => {
  const videoId = req.params.get("videoId");
  const type = req.params.get("type");
  DB.update();
  const video = DB.videos.find((video) => video.videoId === videoId);
  if (!video) {
    return handleErr({
      status: 404,
      message: "Video not Found!"
    })
  };
  let file;
  let mimeType;
  let fileName;
  switch (type) {
    case "thumbnail":
      try {
        file = await fs.open(`./storage/${videoId}/thumbnail.jpg`, "r");
        mimeType = "image/jpeg"
      } catch (error) {
        console.log(error);

        if (error.code === "ENOENT") {
          return handleErr({
            status: 404,
            message: "Video not Found!"
          })
        }
      }
      break;
    case "original":
      try {
        file = await fs.open(`./storage/${videoId}/original.mp4`, "r");
        mimeType = "video/mp4";
        fileName = `${video.name}.${video.extension}`
      } catch (error) {
        console.log(error);
        if (error.code === "ENOENT") {
          return handleErr({
            status: 404,
            message: "Video not Found!"
          })
        }
      }

      break;
    case "audio":
      try {
        file = await fs.open(`./storage/${videoId}/audio.aac`, "r");
        mimeType = "audio/aac"
        fileName = `${video.name}-audio.aac`;
      } catch (error) {
        console.log(error);
      }
      break;
    case "resize":
      const dimensions = req.params.get("dimensions");
      try {
        file = await fs.open(`./storage/${videoId}/${dimensions}.${video.extension}`, "r");
        mimeType = video.extension
        fileName = `${video.name}-${dimensions}.${video.extension}`;
        break;
      } catch (error) {

      }
      break
    default:
      break;
  }
  const stats = await file.stat()
  const readStream = file.createReadStream();
  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Length", stats.size);
  if (type !== "thumbnail") {
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  }
  res.status(200);
  try {
    await pipeline(readStream, res);
  } catch (error) {
    console.log("pipeline error");
  }
  file.close()
}

const extractAudio = async (req, res, handleErr) => {
  const videoId = req.params.get("videoId");
  DB.update();
  const video = DB.videos.find((video) => {
    return video.videoId === videoId
  });
  if (!video) {
    return handleErr({
      status: 404,
      message: "Video not Found!"
    })
  };
  let file;
  let mimetype;
  let fileName;
  if (video.extractedAudio) {
    // try {
    //   file = await fs.open(`./storage/${video.videoId}/audio.aac`);
    //   mimetype = "audio/acc";
    //   fileName = `${video.name}-audio.aac`;
    // } catch (error) {
    //   console.log(error);
    //   return handleErr({
    //     status: 404,
    //     message: "Video not Found!"
    //   })
    // }
    // const stats = await file.stat();
    // const readStream = file.createReadStream();
    // res.setHeader("Content-Type", mimetype);
    // res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    // res.setHeader("Content-Length", stats.size);
    // try {
    //   await pipeline(readStream, res);
    // } catch (error) {
    //   console.log("pipeline error");
    // }
    return handleErr({
      status: 400,
      message: "The audio has already been extracted for this video"
    })
  } else {
    const originalVideoPath = `./storage/${video.videoId}/original.${video.extension}`;
    const targetAudioPath = `./storage/${video.videoId}/audio.aac`;
    try {
      await FF.extractAudio(originalVideoPath, targetAudioPath);
      video.extractedAudio = true;
      DB.save();
      res.status(200).json({ status: "success", message: "Audio was extracted successfully" });
    } catch (error) {
      util.deleteFile(targetAudioPath);
      handleErr(error);
    }
  }
}

const resizeVideo = async (req, res, handleErr) => {
  const videoId = req.body.videoId;
  const width = Number(req.body.width);
  const height = Number(req.body.height);
  DB.update();
  const video = DB.videos.find((video) => video.videoId === videoId);
  if (!video) {
    return handleErr({
      status: 404,
      message: "Video not Found!"
    })
  };
  video.resizes[`${width}x${height}`] = { processing: true };
  DB.save()
  if (cluster.isPrimary) {
    jobs.enqueue({
      type: "resize",
      videoId,
      width,
      height
    })
  } else {
    process.send({
      messageType: "new-resize",
      data: {
        videoId,
        width,
        height
      }
    });
  }

  res.status(200).json({ status: "success", message: "Video is being Processed." })
}

const controllers = { getVideos, uploadVideo, getVideosAsset, extractAudio, resizeVideo };
module.exports = controllers