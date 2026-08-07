/**
 * 用于处理 compile_commands.json
 * 使用方法： `tsx index.ts /path/to/ue /path/to/game.uproject`
 * @license MIT
 * @author n9gc
 */
declare module './index.ts';

import { spawnSync } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import * as z from 'zod';

function repPath<T extends string | undefined>(path: T): T;
function repPath(path: string | undefined): string | undefined {
	if (!path) return path;
	return path.replaceAll(
		/([A-Z]):[/\\]/g,
		(_, disk: string) => `/mnt/${disk.toLowerCase()}/`,
	);
}

function toWinPath(path: string) {
	return path.replaceAll(
		/^\/mnt\/([a-z])\//g,
		(_, disk: string) => `${disk.toUpperCase()}:/`,
	);
}

async function unfoldRsp(line: string): Promise<string> {
	line = repPath(line);
	const rspFiles: Readonly<Record<'winRsp' | 'wslRsp', string>>[] = [];
	line = line.replaceAll(/@"([^"]*)"/g, (_, winRsp) => {
		const wslRsp = `${winRsp}.wsl${path.extname(winRsp)}`;
		rspFiles.push({ winRsp, wslRsp });
		return `@"${wslRsp}"`;
	});
	await Promise.all(
		rspFiles.map(async ({ winRsp, wslRsp }) => {
			const winRspContent = await fsp.readFile(winRsp);
			const wslRspLines = await Promise.all(
				winRspContent
					.toString()
					.split('\n')
					.map(line => unfoldRsp(line)),
			);
			const wslRspContent = wslRspLines.join('\n');
			await fsp.writeFile(wslRsp, wslRspContent);
		}),
	);
	return line;
}

const Commands = z
	.object({
		file: z.string().optional(),
		command: z.string().optional(),
		directory: z.string().optional(),
		output: z.string().optional(),
	})
	.readonly()
	.array()
	.readonly();

const ueFolder = process.argv.at(2);
if (!ueFolder) throw new Error('No ue folder');
console.log(`ue folder: ${ueFolder}`);

const projectFile = process.argv.at(3);
if (!projectFile) throw new Error('No project file');
console.log(`project file: ${projectFile}`);
const projectName = path.basename(projectFile, path.extname(projectFile));

const cmdCommand = [
	toWinPath(path.join(ueFolder, 'Engine/Build/BatchFiles/Build.bat'))
		.replaceAll('/', '\\')
		.replaceAll(' ', '^ '),
	`${projectName}Editor`,
	'Win64',
	'Development',
	`-Project=${toWinPath(projectFile)
		.replaceAll('/', '\\')
		.replaceAll(' ', '^ ')}`,
	'-mode=GenerateClangDatabase',
].join(' ');

console.log(cmdCommand);

spawnSync('cmd.exe', [
	'/c',
	cmdCommand,
], { stdio: 'inherit' });

const fileName = path.join(ueFolder, 'compile_commands.json');
const fileContent = await fsp.readFile(fileName);
const winCommands = Commands.parse(JSON.parse(fileContent.toString()));
const processes = Promise.all(
	winCommands.map(async ({ file, command, directory, output }) => {
		file = repPath(file);
		directory = repPath(directory);
		output = repPath(output);
		command &&= await unfoldRsp(command);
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

