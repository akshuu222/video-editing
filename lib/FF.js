/* 
to create a thumbnail from a video 
ffmpeg -i <video-file-name> -ss <number - on which second you want to get the frame> -vframes <number - how many frames do you want>  <outputfile-name>.<outfile-extension>
 */
const { spawn } = require("node:child_process");
const FF = {};

FF.makeThumbnail = (videoFile, thumbnail) => {
  return new Promise((res, rej) => {
    const childProcess = spawn("ffmpeg", ["-i", videoFile, "-ss", "15", "-vframes", "1", thumbnail]);
    childProcess.on("error", (err) => {
      rej(err)
    });
    childProcess.on("close", (code) => {
      if (code === 0) {
        res()
      } else {
        rej(`FFmpeg exited with code ${code}`)
      }
    })
  })
}
/*
to get the info about the video in json
ffprobe -v quiet -print_format json -show_format -show_streams original.mp4

// it shows only dimensions
ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 original.mp4
*/
FF.getDimensions = (videoFile) => {
  return new Promise((res, rej) => {
    const childProcess = spawn("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", videoFile]);
    childProcess.on("error", (err) => {
      rej(err)
    })
    let dimensions = "";
    childProcess.stdout.on("data", (chunk) => {
      dimensions += chunk
    });
    childProcess.on("exit", (code) => {
      if (code === 0) {
        dimensions = dimensions.replace(/\s/g, "").split(",")
        res({
          width: Number(dimensions[0]),
          height: Number(dimensions[1])
        })
      } else {
        rej(`FFprobe exited with code ${code}`)
      }
    })
  })
}



/*
  to get the audio from a video file
  ffmfeg -i <videofile> -vn -c:a copy <audiofile>
  -i input
  -vn not process the video stream
  -c:a copy audio

  ffmpeg -i input_video.mp4 -vn -c:a copy output_audio.aac
*/

FF.extractAudio = (originalVideoPath, targetAudioPath) => {
  return new Promise((res, rej) => {
    const childProcess = spawn("ffmpeg", ["-i", originalVideoPath, "-vn", "-c:a", "copy", targetAudioPath]);
    childProcess.on("error", (err) => {
      rej(err);
    });
    childProcess.on("exit", (code) => {
      if (code === 0) {
        res()
      } else {
        rej(`FFmpeg exited with code ${code}`);
      }
    })
  })
}


/*

resize video 
ffmpeg -y -i <video> -vf scale=320:240 -c:a copy <video-output>
-y for overwrite file without prompt
-c:a copy audio as it is

*/
FF.resize = (originalVideoPath, targetVideoPath, width, height) => {
  return new Promise((res, rej) => {
    const childProcess = spawn("ffmpeg", ["-y", "-i", originalVideoPath, "-vf", `scale=${width}:${height}`, "-c:a", "copy", targetVideoPath]);
    childProcess.on("error", (err) => {
      rej(err);
    });
    childProcess.on("exit", (code) => {
      console.log("exited with code", code);
      if (code === 0) {
        res()
      } else {
        rej(`FFmpeg exited with code ${code}`);
      }
    });
  })
}

module.exports = FF


