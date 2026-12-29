import { CookieJar } from 'tough-cookie'
import { load } from 'cheerio/slim'

export const OBS = 'https://obs.bozok.edu.tr'
export const LOGIN = `${OBS}/login.aspx?lang=tr-TR`
export function redirectTarget(location:string,base:URL):URL {
  const target=new URL(location,base)
  // Legacy IIS applications can build an absolute HTTP URL behind a proxy.
  // Upgrade only the exact OBS host; never transmit anything over HTTP.
  if(target.protocol==='http:' && target.hostname===new URL(OBS).hostname && !target.port)target.protocol='https:'
  if(target.origin!==OBS || target.username || target.password)throw new ObsError('unexpected_page','redirect_external_origin')
  return target
}
export class ObsError extends Error {
  constructor(public code: 'login_failed'|'verification_required'|'session_expired'|'unexpected_page'|'obs_unavailable', public stage?:string) { super(code) }
}

const CAPTCHA_SELECTOR = 'input[name*="captcha" i],iframe[src*="captcha" i],.g-recaptcha,.cf-turnstile'
const STEP_UP_SELECTOR = 'input[name*="YeniSifre" i],input[name*="DogrulamaKod" i],input[name*="SmsKod" i],input[name*="Otp" i]'
const STUDENT_PANEL = /Öğrenci Web|Güvenli çıkış|Güvenli Çıkış/i

export function loginFields(html: string, url: string, username: string, password: string) {
  const $ = load(html)
  const form = $('input[name="txtPassword"]').closest('form')
  if (!form.length || !$('input[name="txtLogin"]').length) throw new ObsError('unexpected_page')
  const action = new URL(form.attr('action') || url,url)
  if (action.origin !== OBS || action.username || action.password || action.hash) throw new ObsError('unexpected_page')
  if ($(CAPTCHA_SELECTOR).length) throw new ObsError('verification_required')
  const fields = new URLSearchParams()
  form.find('input[type="hidden"][name]').each((_,node) => { fields.append($(node).attr('name')!, $(node).attr('value') || '') })
  if (!fields.has('__VIEWSTATE') || !fields.has('__EVENTVALIDATION')) throw new ObsError('unexpected_page')
  fields.set('txtLogin',username); fields.set('txtPassword',password)
  fields.set('btnLogin',form.find('[name="btnLogin"]').attr('value') || 'Giriş')
  return { action: action.href, fields }
}

export class ObsClient {
  private jar = new CookieJar()
  private phase='initial'
  constructor(private transport: typeof fetch = fetch) {}
  async clear() { await this.jar.removeAllCookies() }
  async page(url: string, body?: URLSearchParams): Promise<{html:string,url:string}> {
    let target = new URL(url,OBS)
    let post = body
    try {
      for (let hop=0;hop<6;hop++) {
        if (target.origin !== OBS || target.username || target.password) throw new ObsError('unexpected_page',`${this.phase}:target_origin`)
        const cookie = await this.jar.getCookieString(target.href)
        const response = await this.transport(target.href, {
          method: post ? 'POST':'GET', redirect:'manual', signal:AbortSignal.timeout(15000),
          headers:{ Accept:'text/html', ...(cookie?{Cookie:cookie}:{}), ...(post?{'Content-Type':'application/x-www-form-urlencoded',Origin:OBS,Referer:LOGIN}:{}) },
          body:post?.toString()
        })
        for (const value of response.headers.getSetCookie()) await this.jar.setCookie(value,target.href)
        if ([301,302,303,307,308].includes(response.status)) {
          const location=response.headers.get('location')
          await response.body?.cancel()
          if (!location)throw new ObsError('unexpected_page',`${this.phase}:redirect_missing`)
          if(post && [307,308].includes(response.status))throw new ObsError('unexpected_page',`${this.phase}:post_redirect_${response.status}`)
          target=redirectTarget(location,target); post=undefined; continue
        }
        if (!response.ok) { await response.body?.cancel(); throw new ObsError('obs_unavailable',`${this.phase}:http_${response.status}`) }
        if (!response.headers.get('content-type')?.toLowerCase().includes('text/html')) { await response.body?.cancel(); throw new ObsError('unexpected_page',`${this.phase}:response_content_type`) }
        const reader=response.body?.getReader()
        if (!reader) throw new ObsError('obs_unavailable')
        const chunks:Uint8Array[]=[]; let bytes=0
        try { while(true) { const {done,value}=await reader.read(); if(done)break; bytes+=value.length; if(bytes>2_000_000)throw new ObsError('unexpected_page',`${this.phase}:response_too_large`); chunks.push(value) } }
        finally { await reader.cancel() }
        return {html:Buffer.concat(chunks).toString('utf8'),url:target.href}
      }
      throw new ObsError('unexpected_page',`${this.phase}:redirect_limit`)
    } catch(error) {
      if(error instanceof ObsError){error.stage??=this.phase;throw error}
      const cause=error instanceof Error?error.name:'Error'
      throw new ObsError('obs_unavailable',`${this.phase}:${['TimeoutError','AbortError','TypeError'].includes(cause)?cause:'transport_error'}`)
    }
  }
  async login(username: string,password: string) {
    this.phase='login_form'
    const initial=await this.page(LOGIN)
    const {action,fields}=loginFields(initial.html,initial.url,username,password)
    let result: {html:string,url:string}
    this.phase='login_post'
    try { result=await this.page(action,fields) }
    finally { fields.delete('txtPassword') }
    const $=load(result.html)
    if ($(CAPTCHA_SELECTOR).length || $(STEP_UP_SELECTOR).length) throw new ObsError('verification_required','login_response')
    const resultPath = new URL(result.url).pathname.toLowerCase().replace(/\/+$/,'')
    if ($('input[name="txtPassword"]').length || resultPath.includes('login.aspx')) {
      // Some Web Forms handlers emit a script redirect instead of HTTP Location.
      // Confirm the session with a read-only dashboard GET; never repeat the password POST.
      this.phase='dashboard_check'
      const dashboard=await this.page(`${OBS}/dashboard.aspx`)
      const dashboardForm=load(dashboard.html)
      const dashboardPath=new URL(dashboard.url).pathname.toLowerCase().replace(/\/+$/,'')
      if(!dashboardPath.includes('login.aspx')&&!dashboardForm('input[name="txtPassword"]').length&&!dashboardForm(CAPTCHA_SELECTOR).length&&!dashboardForm(STEP_UP_SELECTOR).length&&STUDENT_PANEL.test(dashboardForm.text()))return dashboard
      throw new ObsError('login_failed','credentials_rejected')
    }
    if (resultPath === '/dashboard.aspx' || STUDENT_PANEL.test($.text())) return result
    // OBS may redirect authenticated students to an announcement, survey or landing page first.
    this.phase='dashboard_check'
    const dashboard=await this.page(`${OBS}/dashboard.aspx`)
    const dashboardForm=load(dashboard.html)
    const dashboardPath=new URL(dashboard.url).pathname.toLowerCase().replace(/\/+$/,'')
    if (!dashboardPath.includes('login.aspx') && !dashboardForm('input[name="txtPassword"]').length && !dashboardForm(CAPTCHA_SELECTOR).length && !dashboardForm(STEP_UP_SELECTOR).length && STUDENT_PANEL.test(dashboardForm.text())) return dashboard
    throw new ObsError('verification_required','login_destination')
  }
  async academicPage(path: string) {
    this.phase='academic_read'
    const page=await this.page(path)
    if (new URL(page.url).pathname.toLowerCase().includes('login.aspx') || (page.html.includes('txtPassword') && load(page.html)('input[name="txtPassword"]').length)) throw new ObsError('session_expired')
    return page.html
  }
  async listedAttendance(path: string) {
    const html=await this.academicPage(path)
    const $=load(html)
    // Listing is a read-only academic query. Preserve the current year/term values.
    const button=$('#btnListele_input,input[name="btnListele"],button[name="btnListele"]').first()
    if(!button.length)return html
    const form=button.closest('form')
    const action=new URL(form.attr('action')||path,new URL(path,OBS))
    if(action.origin!==OBS||action.pathname.toLowerCase()!=='/ogrenci/ogr0123/default.aspx')throw new ObsError('unexpected_page','attendance_form_action')
    const fields=new URLSearchParams()
    form.find('input[name]:not(:disabled),select[name]:not(:disabled)').each((_,node)=>{
      const field=$(node),type=(field.attr('type')||'').toLowerCase()
      if(['submit','button','image','file','password'].includes(type))return
      if(['checkbox','radio'].includes(type)&&!field.is(':checked'))return
      const value=field.val()
      if(typeof value==='string')fields.append(field.attr('name')!,value)
    })
    if(!fields.has('__VIEWSTATE')||!fields.has('__EVENTVALIDATION'))throw new ObsError('unexpected_page','attendance_form_state')
    const name=button.attr('name')
    if(!name)return html
    fields.set(name,button.attr('value')||'Listele')
    this.phase='attendance_list'
    const result=await this.page(action.href,fields)
    if(new URL(result.url).pathname.toLowerCase().includes('login.aspx')||(result.html.includes('txtPassword')&&load(result.html)('input[name="txtPassword"]').length))throw new ObsError('session_expired')
    return result.html
  }
}
