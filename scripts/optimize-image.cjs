const sharp = require('sharp');
sharp(process.argv[2]).rotate().resize({width:2200,withoutEnlargement:true}).webp({quality:82,effort:5}).toFile(process.argv[3]).catch(error=>{console.error(error.message);process.exitCode=1;});
