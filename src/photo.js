export async function preparePhoto(file){
  if(!file?.size) return null
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024) throw Error('Choose a JPG, PNG or WebP photo under 10 MB.')
  const bitmap=await createImageBitmap(file)
  try {
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    for(const quality of [.8,.65,.5,.35]){
      const data=canvas.toDataURL('image/jpeg',quality)
      if(data.length<=350000) return data
    }
    throw Error('Choose a smaller photo.')
  } finally { bitmap.close() }
}
