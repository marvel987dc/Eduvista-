export const publicProfileFields = 'id,name,bio,program,visible,school,city,origin,arrived_on,canada_experience,campus_experience,recommendations,favorite_food,favorite_restaurants,favorite_activities,member_joined_at'
export const publicCardFields = 'id,name,bio,program,visible,school,city,origin,arrived_on,member_joined_at'
export const isPhoto = value => typeof value==='string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value)
export function mapsLink(place,city=''){
  return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([place,city,'Canada'].filter(Boolean).join(', '))
}
