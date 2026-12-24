export type MediaCategory = 'image' | 'video' | 'tts' | 'asr' | 'audio';
export type MediaUnit = 'image' | 'second' | 'minute' | 'hour' | '1k_characters' | '10k_characters' | 'call' | 'video' | 'voice' | 'song';
export type MediaCharge = 'input' | 'output' | 'combined' | 'service';
export interface MediaQuote {
  id: string; vendorId: string; modelId: string; category: MediaCategory;
  charge: MediaCharge; unit: MediaUnit; price: number; condition: string; sourceUrl: string; checkedAt: string;
}
export const MEDIA_CATEGORIES: {id:MediaCategory;label:string;hint:string}[] = [
  {id:'image',label:'图像生成',hint:'文生图、编辑'},
  {id:'video',label:'视频生成',hint:'分辨率、时长'},
  {id:'tts',label:'语音合成',hint:'按字符计费'},
  {id:'asr',label:'语音识别',hint:'音频转写'},
  {id:'audio',label:'音频生成',hint:'按音频计费'},
];
export const MEDIA_UNITS: Record<MediaUnit,{label:string;quantity:string;divisor:number;whole:boolean;initial:number}> = {
  image:{label:'张',quantity:'计费图片张数',divisor:1,whole:true,initial:100},
  second:{label:'秒',quantity:'计费秒数',divisor:1,whole:false,initial:60},
  minute:{label:'分钟',quantity:'计费秒数',divisor:60,whole:false,initial:60},
  hour:{label:'小时',quantity:'计费秒数',divisor:3600,whole:false,initial:3600},
  '1k_characters':{label:'千字符',quantity:'计费字符数',divisor:1000,whole:true,initial:10000},
  '10k_characters':{label:'万字符',quantity:'计费字符数',divisor:10000,whole:true,initial:10000},
  call:{label:'次',quantity:'计费次数',divisor:1,whole:true,initial:100},
  video:{label:'条视频',quantity:'计费视频条数',divisor:1,whole:true,initial:10},
  voice:{label:'个音色',quantity:'计费音色数',divisor:1,whole:true,initial:1},
  song:{label:'首',quantity:'计费歌曲数',divisor:1,whole:true,initial:10},
};
export const MEDIA_CHARGES:Record<MediaCharge,string>={input:'输入',output:'输出',combined:'输入及输出',service:'服务计费'};
export function mediaCost(quote:MediaQuote, raw:string):number|null {
  if (!raw.trim()) return null;
  const qty=Number(raw);
  const info=MEDIA_UNITS[quote.unit];
  if(!Number.isFinite(qty)||qty<0||qty>1e12||(info.whole&&!Number.isInteger(qty)))return null;
  return quote.price*qty/info.divisor;
}
export const mediaMoney = (n:number) => n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:8});
