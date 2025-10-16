const fs = require("node:fs/promises");
const util = {};

// delete a File if exists,if not the function will not throw an error
util.deleteFile = async (path) => {
  try {
    await fs.unlink(path);
  } catch (error) {

  }
};

// delete a folder if exists,if not the function will not throw an error
util.deleteFolder = async (path) => {
  try {
    await fs.rm(path, { recursive: true });
  } catch (error) {

  }
};

module.exports = util