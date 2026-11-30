'use strict';
const {inflateRawSync}=require('node:zlib');
const DOWNLOAD='https://www.tugcu.co/s/Odachi.zip';
function extractWoff(buf){
  let end=-1;
  for(let i=buf.length-22;i>=Math.max(0,buf.length-66000);i--){
    if(buf.readUInt32LE(i)===0x06054b50){end=i;break;}
  }
  if(end<0)throw Error('Arquivo de fonte inválido');
  const entries=buf.readUInt16LE(end+10),central=buf.readUInt32LE(end+16);
  let off=central;
  for(let j=0;j<entries;j++){
    if(buf.readUInt32LE(off)!==0x02014b50)throw Error('Diretório da fonte inválido');
    const method=buf.readUInt16LE(off+10),compressed=buf.readUInt32LE(off+20);
    const nameLen=buf.readUInt16LE(off+28),extraLen=buf.readUInt16LE(off+30),commentLen=buf.readUInt16LE(off+32);
    const local=buf.readUInt32LE(off+42);
    const filename=buf.subarray(off+46,off+46+nameLen).toString('utf8');
    if(filename==='Webfont/Odachi.woff'){
      if(buf.readUInt32LE(local)!==0x04034b50)throw Error('Fonte inválida');
      const dataOffset=local+30+buf.readUInt16LE(local+26)+buf.readUInt16LE(local+28);
      const raw=buf.subarray(dataOffset,dataOffset+compressed);
      const result=method===8?inflateRawSync(raw):method===0?raw:null;
      if(!result||result.length>1024*1024)throw Error('Formato inválido');
      if(result.toString('ascii',0,4)!=='wOFF')throw Error('Assinatura inválida');
      return result;
    }
    off+=46+nameLen+extraLen+commentLen;
  }
  throw Error('Fonte Odachi não encontrada');
}
module.exports=async function handler(req,res){
  if(req.method!=='GET')return res.status(405).end();
  try{
    const r=await fetch(DOWNLOAD,{signal:AbortSignal.timeout(14000)});
    if(!r.ok)throw Error('Fonte indisponível');
    const archive=Buffer.from(await r.arrayBuffer());
    if(archive.length>2*1024*1024)throw Error('Tamanho inválido');
    const font=extractWoff(archive);
    res.setHeader('Content-Type','font/woff');
    res.setHeader('Cache-Control','public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000');
    res.setHeader('Access-Control-Allow-Origin','*');
    res.status(200).send(font);
  }catch(e){
    console.error('Fonte Odachi:',e.message);
    res.setHeader('Cache-Control','no-store');
    res.status(503).send('Fonte temporariamente indisponível');
  }
};
