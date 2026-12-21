// Accept the original file and decode its contents. The database stores a bounded
// JPEG, which removes original metadata and works across browsers.
const maxStoredLength = 350000
export const acceptedPhotos = 'image/*,.heic,.heif,.tif,.tiff,.jp2,.jxl,.jfif,.bmp,.ico'

async function browserImage(blob){
  try {
    const bitmap=await createImageBitmap(blob)
    return {source:bitmap,width:bitmap.width,height:bitmap.height,close:()=>bitmap.close()}
  } catch {
    const url=URL.createObjectURL(blob)
    const image=new Image()
    try{
      image.src=url
      await image.decode()
      return {source:image,width:image.naturalWidth,height:image.naturalHeight,close:()=>URL.revokeObjectURL(url)}
    }catch(error){
      URL.revokeObjectURL(url)
      throw error
    }
  }
}

async function decode(file){
  try{return await browserImage(file)}catch{}
  const header=new Uint8Array(await file.slice(0,16).arrayBuffer())
  const tiff=(header[0]===73&&header[1]===73&&header[2]===42&&header[3]===0)||(header[0]===77&&header[1]===77&&header[2]===0&&header[3]===42)
  if(tiff){
    const module=await import('utif')
    const utif=module.default ?? module
    const buffer=await file.arrayBuffer()
    const pages=utif.decode(buffer)
    const page=pages.find(entry=>entry.t256?.[0]&&entry.t257?.[0])
    if(!page)throw Error('This TIFF does not contain a readable photo.')
    utif.decodeImage(buffer,page)
    const canvas=document.createElement('canvas')
    canvas.width=page.width
    canvas.height=page.height
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(utif.toRGBA8(page)),page.width,page.height),0,0)
    return {source:canvas,width:canvas.width,height:canvas.height,close:()=>{canvas.width=0;canvas.height=0}}
  }
  const {isHeic,heicTo}=await import('heic-to')
  if(await isHeic(file)||/\.hei[cf]$/i.test(file.name||'')||/^image\/hei[cf]/i.test(file.type||'')){
    return await browserImage(await heicTo({blob:file,type:'image/jpeg',quality:.95}))
  }
  throw Error('This photo format could not be decoded. Try exporting it as a JPEG, PNG or WebP.')
}

export async function preparePhoto(file){
  if(!file?.size)return null
  let decoded
  try{
    decoded=await decode(file)
    const {source,width,height}=decoded
    const canvas=document.createElement('canvas')
    for(const maxSide of [1800,1400,1100,850,640,480,320]){
      const scale=Math.min(1,maxSide/Math.max(width,height))
      canvas.width=Math.max(1,Math.round(width*scale))
      canvas.height=Math.max(1,Math.round(height*scale))
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(source,0,0,canvas.width,canvas.height)
      for(const quality of [.92,.85,.76,.65,.5]){
        const data=canvas.toDataURL('image/jpeg',quality)
        if(data.startsWith('data:image/jpeg;base64,')&&data.length<=maxStoredLength)return data
      }
    }
    throw Error('This photo could not be compressed. Try another image.')
  }catch(error){
    if(error instanceof Error&&/could not|does not contain/.test(error.message))throw error
    throw Error('This photo could not be opened. It may use an unsupported camera format or be too large for your device to process.')
  }finally{decoded?.close()}
}
