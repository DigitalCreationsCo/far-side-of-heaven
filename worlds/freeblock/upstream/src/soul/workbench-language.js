const labels = {
  title:['Soul Studio','角色灵魂工作台'], characters:['Choose character','切换角色'], new:['New character','新建角色'],
  clone:['Duplicate character','复制角色'], import:['Import character card','导入角色卡'], export:['Share card','分享卡片'], save:['Save','保存'], apply:['Enter town','进入街区'], online:['Model reply','模型回复'],
  backup:['Private backup','私人备份'], load:['Import','导入'], clear:['New chat','新对话'],
  match:['Matched knowledge','命中知识'], remember:['Included memory','带入记忆'], inspect:['View final prompt and messages','查看最终提示词和消息'],
  none:['None','无'], offline:['Preview only · no model connected','仅预览 · 未连接模型'],
  legacy:['Incomplete card · missing traits default to 50. Check the profile and memory.','旧卡信息不全 · 缺失性格按 50 补齐，请检查人设与记忆。'],
  storage:['Save failed. Back up this character before leaving.','保存失败，离开前请先备份角色。'],
  editors:['Character editors','角色编辑'], body:['Body & Face','形体与五官'], wardrobe:['Hair & Wardrobe','发型与穿搭'],
  persona:['Persona','人设'], memory:['Memory','记忆'], prompt:['System Prompt','全局提示词'],
  preview:['3D Preview','3D 预览'], chat:['Test Chat','试聊'], camera:['Camera','机位'], light:['Lighting','灯光'], tone:['Tone mapping','色调'],
  front:['Front','正面'], angle:['45°','45°'], side:['Side','侧面'], full:['Full','全身'],
  studio:['Neutral Studio','中性摄影棚'], day:['Daylight Street','日光街道'], night:['Mercer Rain Night','Mercer 雨夜'],
  aces:['ACES Filmic','ACES 电影色调'], agx:['AgX','AgX 色调'], resize:['Resize preview','调整预览宽度'],
  message:['Message this character…','给角色发消息…'], send:['Send','发送'], settings:['Model settings','模型设置'],
  model:['Model name','模型名称'], key:['API key','API 密钥'], url:['API address','API 地址'], close:['Close','关闭'],
  test:['Test connection','测试连接'], connected:['Connection verified','连接成功'], kept:['Saved key · leave blank to keep','已保存密钥，留空沿用'],
  saved:['Saved','已保存'], unsaved:['Unsaved changes','尚未保存'], loading:['Loading…','加载中…'], saving:['Saving…','保存中…'],
  working:['Working…','处理中…'], untitled:['Untitled character','未命名角色'], draft:['New character','新建角色'],
  discard:['Discard unsaved changes?','放弃当前未保存的修改吗？'], nameRequired:['Enter a character name in Persona.','请在人设中填写角色名字。'],
  needSave:['Save your character before sending a message.','请先保存角色，再发送消息。'],
  assetError:['The 3D preview could not load. Check the local assets and try again.','3D 预览加载失败，请检查本机资源后重试。'],
  network:['Cannot reach the local service. Check the connection and try again.','无法连接本机服务，请检查连接后重试。'],
  badInput:['Check the fields and try again.','请检查填写内容后重试。'], conflict:['A newer version was saved. Export your draft, then reload.','其他窗口已更新角色，请导出当前草稿后重新加载。'],
  missing:['The character or resource could not be found.','找不到角色或资源。'], unavailable:['The model is unavailable. Check Model settings.','模型不可用，请检查模型设置。'],
  streamError:['The reply was interrupted. Check the model connection and resend.','回复中断，请检查模型连接并重新发送。'],
  auth:['Check the API key and model permissions.','请检查 API 密钥和模型权限。'], quota:['Check the model quota and try again.','请检查模型额度后重试。'],
  tooLarge:['The submitted content is too large. Shorten it and retry.','内容过长，请缩短后重试。']
};
export const label = (key, lang) => labels[key]?.[lang === 'zh' ? 1 : 0] ?? key;
export function explain(error, lang, fallback = 'network') {
  if (error.label) return label(error.label,lang);
  if (lang === 'zh' && /[\u3400-\u9fff]/u.test(error.message)) return error.message;
  const key = ({400:'badInput',401:'auth',402:'quota',403:'auth',404:'missing',409:'conflict',413:'tooLarge',429:'quota',502:'unavailable',503:'unavailable',504:'unavailable'})[error.status];
  return label(key || fallback,lang);
}
