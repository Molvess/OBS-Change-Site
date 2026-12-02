import { describe,it,expect,vi } from 'vitest'
import { ObsClient,OBS,LOGIN,loginFields,redirectTarget } from './obsClient'
const form='<form action="login.aspx"><input type="hidden" name="__VIEWSTATE" value="fixture-state"><input type="hidden" name="__EVENTVALIDATION" value="fixture-validation"><input name="txtLogin"><input type="password" name="txtPassword"><input name="btnLogin" value="Giriş"></form>'
const html=(body:string,headers:Record<string,string>={})=>new Response(body,{headers:{'Content-Type':'text/html',...headers}})
describe('OBS form transport boundaries',()=>{
 it('submits only the attendance listing button with the current Web Forms state',async()=>{
  const source='<form action="Default.aspx?lang=tr-TR"><input type="hidden" name="__VIEWSTATE" value="fresh"><input type="hidden" name="__EVENTVALIDATION" value="valid"><input name="ccYilDonem__cmbYil_Input" value="2026-2027"><input type="submit" id="btnListele_input" name="btnListele" value="Listele"><input type="submit" name="btnIndir" value="İndir"></form>'
  const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(html(source)).mockResolvedValueOnce(html('<table>listed</table>'))
  const client=new ObsClient(transport)
  await client.listedAttendance('/Ogrenci/Ogr0123/Default.aspx?lang=tr-TR')
  const fields=new URLSearchParams(transport.mock.calls[1][1]?.body as string)
  expect(fields.get('btnListele')).toBe('Listele');expect(fields.get('__VIEWSTATE')).toBe('fresh')
  expect(fields.has('btnIndir')).toBe(false);expect(fields.has('txtPassword')).toBe(false)
 })
 it('upgrades legacy same-host redirects while rejecting other hosts and ports',()=>{
  expect(redirectTarget('http://obs.bozok.edu.tr/dashboard.aspx',new URL(LOGIN)).href).toBe(`${OBS}/dashboard.aspx`)
  expect(()=>redirectTarget('http://unexpected.example/dashboard.aspx',new URL(LOGIN))).toThrow('unexpected_page')
  expect(()=>redirectTarget('http://obs.bozok.edu.tr:8080/dashboard.aspx',new URL(LOGIN))).toThrow('unexpected_page')
 })
 it('reports the precise response gate without copying response contents or secrets',async()=>{
  const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(html(form)).mockResolvedValueOnce(new Response('private html omitted',{headers:{'Content-Type':'text/plain'}}))
  await expect(new ObsClient(transport).login('fixture','fictional')).rejects.toMatchObject({code:'unexpected_page',stage:'login_post:response_content_type'})
 })
 it('confirms a session when Web Forms returns HTTP 200 with a script redirect',async()=>{
  const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(html(form)).mockResolvedValueOnce(html('<script>window.location="dashboard.aspx"</script>')).mockResolvedValueOnce(html('<h1>Öğrenci Web</h1><a>Güvenli çıkış</a>'))
  const client=new ObsClient(transport)
  await expect(client.login('fixture','fictional')).resolves.toMatchObject({url:`${OBS}/dashboard.aspx`})
  expect(transport.mock.calls.map(call=>call[1]?.method)).toEqual(['GET','POST','GET'])
 })
 it('posts fresh form state then follows the authenticated redirect with its own cookie',async()=>{
  const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(html(form,{'Set-Cookie':'obs_session=fixture; Secure; HttpOnly; Path=/'})).mockResolvedValueOnce(new Response(null,{status:302,headers:{Location:'/dashboard.aspx'}})).mockResolvedValueOnce(html('<h1>Dashboard</h1>'))
  const client=new ObsClient(transport)
  await client.login('00000000000@ogr.bozok.edu.tr','fictional-password')
  const body=new URLSearchParams(transport.mock.calls[1][1]?.body as string)
  expect(body.get('__VIEWSTATE')).toBe('fixture-state')
  expect(body.get('txtPassword')).toBe('fictional-password')
  expect(transport.mock.calls[1][1]?.headers).toMatchObject({Cookie:'obs_session=fixture'})
  expect(transport.mock.calls[2][1]?.method).toBe('GET')
  expect(transport.mock.calls[2][1]?.body).toBeUndefined()
 })
 it('does not send credentials or cookies to a cross-origin redirect or form action',async()=>{
  expect(()=>loginFields(form.replace('action="login.aspx"','action="https://unexpected.example/"'),LOGIN,'user','secret')).toThrow('unexpected_page')
  const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:302,headers:{Location:'https://unexpected.example/'}}))
  await expect(new ObsClient(transport).page(LOGIN)).rejects.toThrow('unexpected_page')
  expect(transport).toHaveBeenCalledTimes(1)
 })
 it('isolates cookie jars and clears a logged out jar',async()=>{
  const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(html('a',{'Set-Cookie':'s=A; Secure; Path=/'})).mockImplementation(async()=>html('b'))
  const a=new ObsClient(transport),b=new ObsClient(transport)
  await a.page(LOGIN);await b.page(LOGIN);await a.page(`${OBS}/dashboard.aspx`)
  expect(transport.mock.calls[1][1]?.headers).not.toHaveProperty('Cookie')
  expect(transport.mock.calls[2][1]?.headers).toMatchObject({Cookie:'s=A'})
  await a.clear();await a.page(LOGIN)
  expect(transport.mock.calls[3][1]?.headers).not.toHaveProperty('Cookie')
 })
 it('fails explicitly when credentials are rejected or the university session expires',async()=>{
  const transport=vi.fn<typeof fetch>().mockImplementation(async()=>html(form))
  const client=new ObsClient(transport)
  await expect(client.login('test','fictional')).rejects.toThrow('login_failed')
  await expect(client.academicPage('/Ogrenci/Ogr0201/Default.aspx')).rejects.toThrow('session_expired')
 })
 it('halts for CAPTCHA and refuses credential-preserving redirects',async()=>{
  expect(()=>loginFields(form.replace('</form>','<input name="captcha"></form>'),LOGIN,'u','p')).toThrow('verification_required')
  const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:307,headers:{Location:'/dashboard.aspx'}}))
  await expect(new ObsClient(transport).page(LOGIN,new URLSearchParams({p:'fictional'}))).rejects.toThrow('unexpected_page')
 })
})
