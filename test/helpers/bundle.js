import esbuild from 'esbuild';

export default async function bundle (file, define) {
  const { warnings, outputFiles } = await esbuild.build({
    entryPoints: [file],
    write: false,
    bundle: true,
    define
  });
  if (warnings.length) throw new Error('Test build has warnings');
  return outputFiles[0].text;
}
