/**
 * 用于处理 compile_commands.json
 * 使用方法： `tsx index.ts /path/to/ue /path/to/game.uproject`
 * @license MIT
 * @author n9gc
 */
declare module './index.ts';

import fsp from 'node:fs/promises';
import path from 'node:path';
import { Commands, RspRenamer, ubtGenerate, unfoldRsp, wslPath } from './utilities.ts';

const ueFolder = process.argv.at(2);
if (!ueFolder) throw new Error('No ue folder');
console.log(`ue folder: ${ueFolder}`);

const projectFile = process.argv.at(3);
if (!projectFile) throw new Error('No project file');
console.log(`project file: ${projectFile}`);
const projectName = path.basename(projectFile, path.extname(projectFile));
const projectRoot = path.dirname(projectFile);

ubtGenerate(ueFolder, projectFile, projectName);
const fileName = path.join(ueFolder, 'compile_commands.json');
const fileContent = await fsp.readFile(fileName);
const winCommands = Commands.parse(JSON.parse(fileContent.toString()));
const cacheFolder = '/home/eosellmay/project/temp/ue5';
await fsp.mkdir(cacheFolder, { recursive: true });
const renamer = new RspRenamer(projectRoot, cacheFolder);
const processes = Promise.all(
	winCommands.map(async ({ file, command, directory, output }) => {
		file &&= wslPath(file);
		directory &&= wslPath(directory);
		output &&= wslPath(output);
		command &&= await unfoldRsp(command, renamer);
		return {
			file,
			directory,
			output,
			command,
		};
	}),
);
const wslContent = JSON.stringify(Commands.encode(await processes), undefined, '\t');
await fsp.writeFile(fileName, wslContent);
await fsp.writeFile(path.join(projectFile, '/../compile_commands.json'), wslContent);

