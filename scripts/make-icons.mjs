import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
const svg=await readFile(new URL('../public/logo.svg',import.meta.url));
for(const size of [192,512]) await sharp(svg).resize(size,size).png().toFile(new URL(`../public/pwa-${size}.png`,import.meta.url));
const inner=await sharp(svg).resize(410,410).png().toBuffer();
await sharp({create:{width:512,height:512,channels:4,background:'#4f46e5'}}).composite([{input:inner,left:51,top:51}]).png().toFile(new URL('../public/maskable-512.png',import.meta.url));
await sharp(svg).resize(180,180).flatten({background:'#4f46e5'}).png().toFile(new URL('../public/apple-touch-icon.png',import.meta.url));
const images=await Promise.all([16,32,48].map(size=>sharp(svg).resize(size,size).png().toBuffer()));
let offset=6+16*images.length;const entries=[];for(let i=0;i<images.length;i++){const size=[16,32,48][i];const b=images[i];const e=Buffer.alloc(16);e[0]=size===256?0:size;e[1]=size===256?0:size;e[2]=0;e[3]=0;e.writeUInt16LE(1,4);e.writeUInt16LE(32,6);e.writeUInt32LE(b.length,8);e.writeUInt32LE(offset,12);entries.push(e);offset+=b.length;}
const header=Buffer.alloc(6);header.writeUInt16LE(0,0);header.writeUInt16LE(1,2);header.writeUInt16LE(images.length,4);await writeFile(new URL('../public/favicon.ico',import.meta.url),Buffer.concat([header,...entries,...images]));
