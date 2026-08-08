/**
 * 一些基本的小工具
 * @license MIT
 * @author n9gc
 */
declare module './utilities.ts';

import path from 'node:path';
import * as fsp from 'node:fs/promises';
import * as z from 'zod';
import { spawnSync } from 'node:child_process';

/**`compile_commands.json` 的类型 */
export type Commands = z.infer<typeof Commands>;
export const Commands = z
	.object({
		file: z.string().optional(),
		command: z.string().optional(),
		directory: z.string().optional(),
		output: z.string().optional(),
	})
	.readonly()
	.array()
	.readonly();

/**
 * 把任何一行内容中带有 `X:/abc` 或者 `X:\abc` 的文本
 * 中需要替换的部分替换为 `/mnt/x/abc`
 * @param line 文本
 * @returns 替换后的文本
 */
export function wslPath(line: string): string {
	return line.replaceAll(
		/([A-Z]):[/\\]/g,
		(_, disk: string) => `/mnt/${disk.toLowerCase()}/`,
	);
}

/**
 * 把任何一行内容中带有 `X:/abc` 或者 `X:\abc` 的文本
 * 中需要替换的部分替换为 `/mnt/x/abc`
 * @param line 文本
 * @returns 替换后的文本
 */
export function winPath(line: string) {
	return line.replaceAll(
		/\/mnt\/([a-z])\//g,
		(_, disk: string) => `${disk.toUpperCase()}:/`,
	);
}

/**针对 cmd 使用 `^` 对空格进行转义 */
function cmdPath(path: string) {
	return winPath(path)
		.replaceAll('/', '\\')
		.replaceAll(' ', '^ ');
}
/**
 * 使用 UBT 重新生成项目的 `compile_commands.json`
 * @param ueFolder UE 的文件夹
 * @param projectFile 项目的 uproject 文件
 * @param projectName 项目的名字，就是 uproject 文件去掉后缀名
 */
export function ubtGenerate(
	ueFolder: string,
	projectFile: string,
	projectName: string,
) {
	const cmdCommand = [
		cmdPath(path.join(ueFolder, 'Engine/Build/BatchFiles/Build.bat')),
		`${projectName}Editor`,
		'Win64',
		'Development',
		`-Project=${cmdPath(projectFile)}`,
		'-mode=GenerateClangDatabase',
	].join(' ');
	console.log(cmdCommand);
	const result = spawnSync('cmd.exe', [
		'/c',
		cmdCommand,
	], { stdio: 'inherit' });
	if (result.error || result.stderr?.toString()) {
		throw new Error(`UBT Error: ${result.error}\n${result.stderr?.toString()}`);
	}
}

/**用于产生新的 rsp 文件路径 */
export class RspRenamer {
	/**游戏项目对应缓存目录 */
	protected readonly projectCache?: string;
	/**游戏项目根目录 */
	protected readonly projectRoot: string;
	constructor(
		/**游戏项目根目录 */
		projectRoot: string,
		/**缓存根目录 */
		cacheRoot?: string,
	) {
		this.projectRoot = projectRoot;
		const relative = path.relative('/mnt/c', projectRoot);
		this.projectCache = cacheRoot && path.join(cacheRoot, relative);
	}
	/**
	 * 产生新的 rsp 文件路径
	 * @param winRsp 旧的 rsp 文件路径
	 * @returns 新的 rsp 文件路径
	 */
	rename(winRsp: string): string {
		const relative = path.relative(this.projectRoot, winRsp);
		if (`/${relative}/`.includes('/../') || !this.projectCache) {
			return `${winRsp}.wsl${path.extname(winRsp)}`;
		}
		return path.join(this.projectCache, relative);
	}
}

/**
 * 处理文本中的路径，并寻找文本中所有可能的 rsp
 * 深入替换并且生成到 wsl 文件系统的文件夹里
 * @param line 任何一行可能带有 `@"rsp"` 内容或者任何路径的文本
 * @param renamer 用于获得新 rsp 名称
 * @param fatal 用于报错的函数
 * @returns 将其中 rsp 文件替换为翻译后的 rsp 文件，路径也处理好的文本
 */
export async function unfoldRsp(
	line: string,
	renamer: RspRenamer,
	fatal: (info: string, cause?: unknown) => never,
): Promise<string> {
	line = wslPath(line);
	const rspFiles: Readonly<Record<'winRsp' | 'wslRsp', string>>[] = [];
	line = line.replaceAll(/@"([^"]*)"/g, (_, winRsp) => {
		const wslRsp = renamer.rename(winRsp);
		rspFiles.push({ winRsp, wslRsp });
		return `@"${wslRsp}"`;
	});
	await Promise.all(
		rspFiles.map(async ({ winRsp, wslRsp }) => {
			const winRspContent = await fsp.readFile(winRsp)
				.catch(error => fatal(`Cannot read rsp file ${winRsp}`, error));
			const wslRspLines = await Promise.all(
				winRspContent
					.toString()
					.split('\n')
					.map(line => unfoldRsp(line, renamer, fatal)),
			);
			const wslRspContent = wslRspLines.join('\n');
			await fsp.mkdir(path.dirname(wslRsp), { recursive: true })
				.catch(error => fatal(`Cannot make dir for rsp file ${wslRsp}`, error));
			await fsp.writeFile(wslRsp, wslRspContent)
				.catch(error => fatal(`Cannot write to rsp file ${wslRsp}`, error));
		}),
	);
	return line;
}

