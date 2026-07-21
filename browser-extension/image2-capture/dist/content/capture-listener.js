(function(){var e=6,t=8,n=48,r=18,i=96,a=24,o=360,s=[`data-src`,`data-original`,`data-lazy-src`,`data-image`,`data-image-url`,`data-pin-media`,`data-original-src`,`data-actualsrc`,`data-full-src`,`data-orig-src`,`data-high-res-src`];function c(e){let t=u(e.eventTarget);if(!t)return null;let n=d(t,e.clientX,e.clientY);if(!n)return null;let r=ue(n);return r.url?{image:r,domContext:be(n.element)}:null}function l(){return{url:window.location.href,title:document.title,origin:window.location.origin,referrer:document.referrer||void 0,language:document.documentElement.lang||void 0}}function u(e){return e instanceof Element?e:null}function d(e,n,r){let i=new Map;for(let e of re(n,r))f(e,n,r,i,120);let a=e,o=0;for(;a&&a!==document.documentElement&&o<t;)f(a,n,r,i,Math.max(0,90-o*8)),a=a.parentElement,o+=1;return Array.from(i.values()).sort((e,t)=>t.score-e.score)[0]}function f(e,t,r,a,o){let s=ie(e);s&&ee(s,t,r,o,a);let c=ae(e);c&&ne(c,t,r,o+18,a);let l=ye(e);if(l&&te(l,t,r,o-10,a),se(e))return;let u=Array.from(e.querySelectorAll(`img`)).slice(0,n);for(let n of u){let s=n.getBoundingClientRect();g(s)&&(h(s,t,r,i)||ce(e,n))&&ee(n,t,r,o-14,a)}let d=Array.from(e.querySelectorAll(`video`)).slice(0,n);for(let n of d){let s=n.getBoundingClientRect();g(s)&&(h(s,t,r,i)||le(e,n))&&ne(n,t,r,o+4,a)}}function ee(e,t,n,r,i){let a=e.getBoundingClientRect();g(a)&&fe(e)&&p(e,{element:e,kind:`image`,score:r+m(a,t,n)},i)}function te(e,t,n,r,a){let o=e.getBoundingClientRect();g(o)&&h(o,t,n,i)&&p(e,{element:e,kind:`background`,score:r+m(o,t,n)-20},a)}function ne(e,t,n,r,i){let a=e.getBoundingClientRect();g(a)&&he(e)&&p(e,{element:e,kind:`video`,score:r+m(a,t,n)+24},i)}function p(e,t,n){let r=n.get(e);(!r||t.score>r.score)&&n.set(e,t)}function re(e,t){return!Number.isFinite(e)||!Number.isFinite(t)?[]:document.elementsFromPoint(e,t)}function ie(e){if(e instanceof HTMLImageElement)return e;let t=e.closest(`img`);return t instanceof HTMLImageElement?t:null}function ae(e){if(e instanceof HTMLVideoElement)return e;let t=e.closest(`video`);return t instanceof HTMLVideoElement?t:null}function m(e,t,n){return h(e,t,n,r)?1e3+Math.min(e.width*e.height,12e4)/1e4:h(e,t,n,i)?620-oe(e,t,n):120-oe(e,t,n)/4}function oe(e,t,n){let r=t<e.left?e.left-t:t>e.right?t-e.right:0,i=n<e.top?e.top-n:n>e.bottom?n-e.bottom:0;return Math.hypot(r,i)}function h(e,t,n,r=0){return t>=e.left-r&&t<=e.right+r&&n>=e.top-r&&n<=e.bottom+r}function g(e){return e.width>=a&&e.height>=a}function se(e){if(e===document.body)return!0;let t=e.getBoundingClientRect();return t.width>window.innerWidth*.82&&t.height>window.innerHeight*.82}function ce(e,t){return le(e,t)}function le(e,t){let n=e.getBoundingClientRect(),r=t.getBoundingClientRect();return!g(n)||!g(r)?!1:r.width*r.height/(n.width*n.height)>.28}function ue(e){return e.kind===`image`&&e.element instanceof HTMLImageElement?de(e.element):e.kind===`video`&&e.element instanceof HTMLVideoElement?me(e.element):ve(e.element)}function de(e){let t=e.getBoundingClientRect(),n=pe(e),r=x(n)??``;return{mediaType:`image`,url:C(r),originalSrc:e.getAttribute(`src`)??void 0,currentSrc:e.currentSrc||void 0,srcset:e.getAttribute(`srcset`)??void 0,alt:e.alt||void 0,title:e.title||void 0,fileName:w(r),mimeType:T(r),naturalWidth:e.naturalWidth||void 0,naturalHeight:e.naturalHeight||void 0,renderedWidth:Math.round(t.width),renderedHeight:Math.round(t.height),candidateUrls:n,renderedRect:_(t)}}function fe(e){return x(pe(e))}function pe(e){let t=Array.from(e.closest(`picture`)?.querySelectorAll(`source[srcset]`)??[]).flatMap(e=>Se(e.getAttribute(`srcset`))),n=b(`og:image`);return S([e.currentSrc,e.src,...Se(e.getAttribute(`srcset`)),...t,...s.map(t=>e.getAttribute(t)),n].filter(Boolean).map(e=>C(e)))}function me(e){let t=e.getBoundingClientRect(),n=ge(e),r=x(n)??``;return{mediaType:`video`,url:C(r),originalSrc:e.getAttribute(`src`)??void 0,currentSrc:e.currentSrc||void 0,srcset:void 0,alt:e.getAttribute(`aria-label`)??e.title??void 0,title:e.title||e.getAttribute(`aria-label`)||void 0,fileName:w(r),mimeType:T(r)??_e(e),naturalWidth:e.videoWidth||Math.round(t.width)||void 0,naturalHeight:e.videoHeight||Math.round(t.height)||void 0,renderedWidth:Math.round(t.width),renderedHeight:Math.round(t.height),candidateUrls:n,renderedRect:_(t)}}function he(e){return x(ge(e))}function ge(e){let t=Array.from(e.querySelectorAll(`source[src]`)).map(e=>e.src||e.getAttribute(`src`));return S([e.currentSrc,e.src,e.poster,...t,...s.map(t=>e.getAttribute(t))].filter(Boolean).filter(e=>!e.startsWith(`blob:`)).map(e=>C(e)).filter(we))}function _e(e){return Array.from(e.querySelectorAll(`source[type]`)).map(e=>e.type).find(e=>e.startsWith(`video/`))||void 0}function _(e){return{x:Math.round(e.x),y:Math.round(e.y),width:Math.round(e.width),height:Math.round(e.height),devicePixelRatio:window.devicePixelRatio||1}}function ve(e){let t=e.getBoundingClientRect(),n=v(getComputedStyle(e).backgroundImage),r=x(n);return{mediaType:`image`,url:C(r??``),originalSrc:r??void 0,fileName:w(r),mimeType:T(r),renderedWidth:Math.round(t.width),renderedHeight:Math.round(t.height),candidateUrls:n,renderedRect:_(t)}}function ye(t){let n=t,r=0;for(;n&&r<e;){if(v(getComputedStyle(n).backgroundImage)[0])return n;n=n.parentElement,r+=1}return null}function v(e){if(!e||e===`none`)return[];let t=[];for(let n of e.matchAll(/url\\((['"]?)(.*?)\\1\\)/g))n[2]&&t.push(C(n[2]));return S(t)}function be(e){let t=e.closest(`a[href]`),n=e.closest(`figure`)?.querySelector(`figcaption`),r=xe(e);return{elementTagName:e.tagName.toLowerCase(),elementClasses:Array.from(e.classList).slice(0,12),elementId:e.id||void 0,ariaLabel:e.getAttribute(`aria-label`)??void 0,nearestLinkUrl:t instanceof HTMLAnchorElement?t.href:void 0,nearestFigcaption:y(n?.textContent),surroundingText:r,selectedText:y(window.getSelection()?.toString()),metaDescription:b(`description`),openGraphTitle:b(`og:title`),openGraphDescription:b(`og:description`),openGraphImage:b(`og:image`)}}function xe(e){return y([e.getAttribute(`alt`),e.getAttribute(`title`),e.getAttribute(`aria-label`),e.closest(`a`)?.textContent,e.parentElement?.textContent,e.parentElement?.parentElement?.textContent].filter(Boolean).join(` `))}function y(e){let t=e?.replace(/\\s+/g,` `).trim();if(t)return t.slice(0,o)}function b(e){let t=e.startsWith(`og:`)?`meta[property="${CSS.escape(e)}"]`:`meta[name="${CSS.escape(e)}"]`;return y(document.querySelector(t)?.getAttribute(`content`))}function x(e){return e.find(e=>e&&e.trim().length>0)}function Se(e){return e?e.split(`,`).map(Ce).filter(e=>!!e).sort((e,t)=>t.weight-e.weight).map(e=>C(e.url)):[]}function Ce(e){let[t,n]=e.trim().split(/\s+/);return t?n?n.endsWith(`w`)?{url:t,weight:Number.parseFloat(n)||1}:n.endsWith(`x`)?{url:t,weight:(Number.parseFloat(n)||1)*1e4}:{url:t,weight:1}:{url:t,weight:1}:null}function S(e){return Array.from(new Set(e.filter(Boolean)))}function C(e){try{return new URL(e,window.location.href).href}catch{return e}}function w(e){if(!(!e||e.startsWith(`data:`)))try{return new URL(e,window.location.href).pathname.split(`/`).filter(Boolean).at(-1)||void 0}catch{return}}function T(e){if(!e)return;if(e.startsWith(`data:`))return/^data:([^;,]+)/.exec(e)?.[1];let t=e.toLowerCase();if(t.endsWith(`.jpg`)||t.endsWith(`.jpeg`))return`image/jpeg`;if(t.endsWith(`.png`))return`image/png`;if(t.endsWith(`.webp`))return`image/webp`;if(t.endsWith(`.gif`))return`image/gif`;if(t.endsWith(`.avif`))return`image/avif`;if(t.endsWith(`.mp4`)||t.endsWith(`.m4v`))return`video/mp4`;if(t.endsWith(`.webm`))return`video/webm`;if(t.endsWith(`.mov`))return`video/quicktime`;if(t.endsWith(`.ogv`)||t.endsWith(`.ogg`))return`video/ogg`}function we(e){if(T(e)?.startsWith(`video/`))return!0;try{let t=new URL(e,window.location.href);return/(^|[/?&=._-])(mp4|webm|mov|m4v|ogv)([/?&=._-]|$)/i.test(t.href)}catch{return!1}}var Te=`image2-capture-overlay-host`,E;function D(e,t,n){let r=Ee(),i=Oe(t);r.innerHTML=`
    <style>
      .image2-capture-toast {
        align-items: center;
        background: ${i.background};
        border: 1px solid ${i.border};
        border-radius: 18px;
        box-shadow: 0 16px 40px rgba(15, 23, 42, 0.18);
        color: ${i.color};
        display: inline-flex;
        font: 500 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        gap: 8px;
        min-width: 0;
        max-width: min(520px, calc(100vw - 36px));
        padding: 10px 14px;
        position: fixed;
        right: 18px;
        top: 18px;
        z-index: 2147483647;
      }
      .image2-capture-dot {
        background: ${i.dot};
        border-radius: 999px;
        flex: 0 0 auto;
        height: 8px;
        width: 8px;
      }
      .image2-capture-text {
        overflow-wrap: anywhere;
        white-space: normal;
      }
      .image2-capture-action {
        background: ${i.actionBackground};
        border: 0;
        border-radius: 999px;
        color: ${i.actionColor};
        cursor: pointer;
        flex: 0 0 auto;
        font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        height: 28px;
        padding: 0 10px;
      }
    </style>
    <div class="image2-capture-toast" role="status" aria-live="polite">
      <span class="image2-capture-dot"></span>
      <span class="image2-capture-text">${ke(e)}</span>
      ${n?`<button class="image2-capture-action" type="button">${ke(n.label)}</button>`:``}
    </div>
  `,r.querySelector(`.image2-capture-action`)?.addEventListener(`click`,()=>n?.onClick()),E&&window.clearTimeout(E),n||(E=window.setTimeout(()=>{r.innerHTML=``},t===`loading`?8e3:2200))}function Ee(){let e=document.getElementById(Te);if(e?.shadowRoot)return e.shadowRoot;let t=document.createElement(`div`);t.id=Te;let n=t.attachShadow({mode:`open`});return De(t),n}function De(e){let t=document.documentElement||document.body;if(t){t.append(e);return}document.addEventListener(`DOMContentLoaded`,()=>(document.documentElement||document.body)?.append(e),{once:!0})}function Oe(e){return e===`success`?{background:`#f0fdf4`,border:`#bbf7d0`,color:`#166534`,dot:`#22c55e`,actionBackground:`#166534`,actionColor:`#ffffff`}:e===`error`?{background:`#fff1f2`,border:`#fecdd3`,color:`#9f1239`,dot:`#f43f5e`,actionBackground:`#9f1239`,actionColor:`#ffffff`}:{background:`#18181b`,border:`#27272a`,color:`#fafafa`,dot:`#60a5fa`,actionBackground:`#fafafa`,actionColor:`#18181b`}}function ke(e){return e.replaceAll(`&`,`&amp;`).replaceAll(`<`,`&lt;`).replaceAll(`>`,`&gt;`).replaceAll(`"`,`&quot;`).replaceAll(`'`,`&#039;`)}function O(e){let t=e instanceof Error?e.message:typeof e==`string`?e:``;return t.includes(`Extension context invalidated`)||t.includes(`Extension context was invalidated`)||t.includes(`context invalidated`)}function k(){try{if(typeof chrome>`u`||!chrome.runtime)return{ok:!1,errorCode:`EXTENSION_RUNTIME_UNAVAILABLE`,message:`Image2 插件运行环境不可用，请重载插件。`};let e=chrome.runtime.id;return{ok:!0,runtime:chrome.runtime,extensionId:e}}catch(e){return{ok:!1,errorCode:O(e)?`EXTENSION_CONTEXT_INVALIDATED`:`EXTENSION_RUNTIME_UNAVAILABLE`,message:j(e)}}}function Ae(){let e=k();if(!e.ok)return e;try{return{ok:!0,version:e.runtime.getManifest().version}}catch(e){return{ok:!1,errorCode:`EXTENSION_CONTEXT_INVALIDATED`,message:j(e)}}}function A(e){let t=k();return t.ok?new Promise(n=>{try{t.runtime.sendMessage(e,e=>{let r=t.runtime.lastError;if(r?.message){n({ok:!1,errorCode:O(r.message)?`EXTENSION_CONTEXT_INVALIDATED`:`EXTENSION_MESSAGE_FAILED`,message:j(r.message)});return}if(!e){n({ok:!1,errorCode:`EXTENSION_MESSAGE_FAILED`,message:`Image2 插件后台没有返回响应，请重载插件后重试。`});return}n({ok:!0,response:e})})}catch(e){n({ok:!1,errorCode:O(e)?`EXTENSION_CONTEXT_INVALIDATED`:`EXTENSION_MESSAGE_FAILED`,message:j(e)})}}):Promise.resolve(je(t))}function j(e){return O(e)?`插件刚刚更新或重载过，请刷新当前网页后再采集。`:e instanceof Error&&e.message?e.message:typeof e==`string`&&e.trim()?e:`Image2 插件通信失败，请重载插件后重试。`}function je(e){return{ok:!1,errorCode:e.errorCode,message:e.message}}var Me=`IMAGE2_CAPTURE_IMAGE`,Ne=`IMAGE2_FETCH_IMAGE_DATA`,Pe=`IMAGE2_CAPTURE_VISIBLE_REGION`,M=`image2-capture-drop-target-host`,Fe=`image2-capture-overlay-host`,N=`image2-screenshot-selection-host`,Ie=`data-image2-capture-instance-id`,P=crypto.randomUUID(),F=30*1024*1024,I=80*1024*1024,Le=8,Re=[`canvas`,`svg`,`input`,`textarea`,`select`,`[contenteditable='true']`,`[role='application']`,`[role='textbox']`,`[aria-multiline='true']`].join(`,`),ze=420,L=12,R=null,z=null,B=null,V=!1,Be=0,H=!1;Ve(),He(),window.addEventListener(`contextmenu`,e=>{We(e)},{capture:!0}),Ge(),qe(),Je(),window.self===window.top&&Ye();function Ve(){Ue(e=>{e.setAttribute(Ie,P)})}function U(){return document.documentElement?.getAttribute(Ie)===P}function He(){for(let e of[M,Fe,N])document.getElementById(e)?.remove()}function Ue(e){let t=document.documentElement||document.body;if(t){e(t);return}document.addEventListener(`DOMContentLoaded`,()=>{let t=document.documentElement||document.body;t&&e(t)},{once:!0})}async function We(e){if(!U())return;let t=e.metaKey?`meta`:e.altKey?`alt`:null;if(!t)return;e.preventDefault(),e.stopPropagation();let n=c({eventTarget:e.target,clientX:e.clientX,clientY:e.clientY});if(!n||!n.image.url){D(`未识别到可采集素材`,`error`);return}await G(n,{modifier:t,mouseButton:`right`,clientX:Math.round(e.clientX),clientY:Math.round(e.clientY)})}function Ge(){if(document.getElementById(M))return;let e=document.createElement(`div`);e.id=M;let t=e.attachShadow({mode:`open`});t.innerHTML=`
    <style>
      :host {
        all: initial;
        color-scheme: light;
      }

      .image2-drop-hit-area {
        bottom: calc(48% - 72px);
        pointer-events: none;
        position: fixed;
        right: 0;
        top: calc(52% - 72px);
        width: 96px;
        z-index: 2147483646;
      }

      .image2-drop-target {
        align-items: center;
        background: #ff3b6b;
        border: 1px solid rgba(255, 255, 255, 0.72);
        border-radius: 999px 0 0 999px;
        box-shadow: 0 14px 36px rgba(244, 63, 94, 0.34);
        color: #fff;
        display: flex;
        font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        gap: 6px;
        height: 40px;
        justify-content: center;
        padding: 0 10px 0 12px;
        pointer-events: auto;
        position: fixed;
        right: 0;
        top: 52%;
        transform: translateY(-50%);
        transition: width 160ms ease, background 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
        width: 42px;
        z-index: 2147483646;
      }

      .image2-drop-target.is-armed {
        width: 104px;
      }

      .image2-drop-target:hover,
      .image2-drop-target.is-over {
        background: #f43f5e;
        box-shadow: 0 18px 46px rgba(244, 63, 94, 0.44);
        width: 118px;
      }

      .image2-drop-target.is-over {
        outline: 3px solid rgba(244, 63, 94, 0.2);
      }

      .image2-drop-target.is-saving {
        background: #18181b;
        box-shadow: 0 18px 46px rgba(24, 24, 27, 0.28);
        width: 142px;
      }

      .image2-drop-target.is-success {
        background: #16a34a;
        box-shadow: 0 18px 46px rgba(22, 163, 74, 0.28);
        width: 122px;
      }

      .image2-drop-target.is-error {
        background: #be123c;
        box-shadow: 0 18px 46px rgba(190, 18, 60, 0.28);
        width: 132px;
      }

      .image2-drop-target svg {
        flex: 0 0 auto;
        height: 18px;
        width: 18px;
      }

      .image2-drop-target span {
        opacity: 0;
        overflow: hidden;
        transition: opacity 120ms ease;
        white-space: nowrap;
        width: 0;
      }

      .image2-drop-target:hover span,
      .image2-drop-target.is-armed span,
      .image2-drop-target.is-over span,
      .image2-drop-target.is-saving span,
      .image2-drop-target.is-success span,
      .image2-drop-target.is-error span {
        opacity: 1;
        width: auto;
      }
    </style>
    <div class="image2-drop-hit-area" aria-hidden="true"></div>
    <div class="image2-drop-target" title="拖拽图片或视频到这里保存到 Image2" aria-label="拖拽图片或视频到这里保存到 Image2">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M5.5 7.5a2 2 0 0 1 2-2h1.2a1.6 1.6 0 0 1 1.28.64l.44.58a1.6 1.6 0 0 0 1.28.64h4.8a2 2 0 0 1 2 2v8.14a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-10Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>
      <span>采集</span>
    </div>
  `;let n=t.querySelector(`.image2-drop-target`),r=n?.querySelector(`span`);if(!n)return;let i=(e,t)=>{n.classList.remove(`is-armed`,`is-over`,`is-saving`,`is-success`,`is-error`),e!==`idle`&&n.classList.add(`is-${e}`),r&&(r.textContent=t??Ke(e))};B={setState:i,isPointInsideDropTarget:(e,t)=>{let r=n.getBoundingClientRect(),i=z?.activated?76:0,a=z?.activated?52:0;return e>=r.left-i&&e<=r.right+i&&t>=r.top-a&&t<=r.bottom+a},reset:()=>i(`idle`)},n.addEventListener(`dragenter`,e=>{U()&&(e.preventDefault(),B?.setState(`over`))}),n.addEventListener(`dragover`,e=>{U()&&(e.preventDefault(),e.dataTransfer.dropEffect=`copy`,B?.setState(`over`))}),n.addEventListener(`dragleave`,()=>{U()&&B?.setState(R?`armed`:`idle`)}),n.addEventListener(`drop`,e=>{U()&&(e.preventDefault(),dt(e))}),q(e)}function Ke(e){return e===`armed`?`拖到这里采集`:e===`over`?`松开保存`:e===`saving`?`保存中`:e===`success`?`已保存`:e===`error`?`保存失败`:`采集`}function qe(){window.addEventListener(`dragstart`,e=>{U()&&(R=c({eventTarget:e.target,clientX:e.clientX,clientY:e.clientY}),R&&B?.setState(`armed`))},{capture:!0}),window.addEventListener(`dragend`,()=>{U()&&(R=null,B?.reset())},{capture:!0})}function Je(){window.addEventListener(`pointerdown`,nt,{capture:!0}),window.addEventListener(`pointermove`,rt,{capture:!0}),window.addEventListener(`pointerup`,it,{capture:!0}),window.addEventListener(`pointercancel`,at,{capture:!0})}function Ye(){window.addEventListener(`keydown`,Xe,{capture:!0}),window.addEventListener(`keyup`,e=>{Rt(e)&&(H=!1)},{capture:!0})}function Xe(e){if(!U()||!Rt(e)||zt(e.target)||H&&e.repeat)return;let t=performance.now(),n=t-Be<=ze;Be=t,H=!0,n&&(e.preventDefault(),e.stopPropagation(),Ze())}function Ze(){let e=k();if(!e.ok){K(e);return}if(V||document.getElementById(N))return;V=!0,B?.reset();let t=document.createElement(`div`);t.id=N;let n=t.attachShadow({mode:`open`});n.innerHTML=`
    <style>
      :host {
        all: initial;
        color-scheme: light;
      }

      :host(.is-hidden-for-capture) {
        opacity: 0 !important;
      }

      .image2-screenshot-surface {
        cursor: crosshair;
        inset: 0;
        position: fixed;
        z-index: 2147483647;
      }

      .image2-screenshot-selection {
        background: rgba(255, 255, 255, 0.08);
        border: 2px solid #ff3b6b;
        border-radius: 7px;
        box-shadow: 0 0 0 9999px rgba(2, 6, 23, 0.24);
        box-sizing: border-box;
        display: none;
        pointer-events: none;
        position: fixed;
      }

      .image2-screenshot-selection.is-visible {
        display: block;
      }

      .image2-screenshot-label,
      .image2-screenshot-hint {
        background: rgba(24, 24, 27, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 7px;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.24);
        color: #fff;
        font: 600 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        pointer-events: none;
        position: fixed;
        white-space: nowrap;
      }

      .image2-screenshot-label {
        display: none;
        padding: 6px 8px;
      }

      .image2-screenshot-label.is-visible {
        display: block;
      }

      .image2-screenshot-hint {
        left: 50%;
        padding: 8px 11px;
        top: 18px;
        transform: translateX(-50%);
      }
    </style>
    <div class="image2-screenshot-surface">
      <div class="image2-screenshot-hint">拖拽选择截图区域，Esc 取消</div>
      <div class="image2-screenshot-selection"></div>
      <div class="image2-screenshot-label"></div>
    </div>
  `;let r=n.querySelector(`.image2-screenshot-surface`),i=n.querySelector(`.image2-screenshot-selection`),a=n.querySelector(`.image2-screenshot-label`);if(!r||!i||!a){V=!1;return}let o={type:`idle`},s=(e,n=`error`)=>{window.removeEventListener(`keydown`,d,!0),V=!1,t.remove(),e&&D(e,n)},c=e=>{U()&&e.button===0&&(e.preventDefault(),e.stopPropagation(),r.setPointerCapture(e.pointerId),o={type:`selecting`,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,currentX:e.clientX,currentY:e.clientY},W(o,i,a))},l=e=>{U()&&(o.type!==`selecting`||o.pointerId!==e.pointerId||(e.preventDefault(),e.stopPropagation(),o={...o,currentX:e.clientX,currentY:e.clientY},W(o,i,a)))},u=e=>{if(!U()||o.type!==`selecting`||o.pointerId!==e.pointerId)return;e.preventDefault(),e.stopPropagation(),r.releasePointerCapture(e.pointerId);let n=It(o.startX,o.startY,e.clientX,e.clientY);if(n.width<L||n.height<L){s(`截图区域太小`,`error`);return}o={type:`saving`,rect:n},W(o,i,a),Qe(n,t).finally(()=>{document.getElementById(N)===t&&s()})};function d(e){U()&&e.key===`Escape`&&(e.preventDefault(),e.stopPropagation(),s(`已取消截图`,`error`))}r.addEventListener(`pointerdown`,c),r.addEventListener(`pointermove`,l),r.addEventListener(`pointerup`,u),r.addEventListener(`pointercancel`,()=>s(`已取消截图`,`error`)),window.addEventListener(`keydown`,d,{capture:!0}),q(t)}async function Qe(e,t){let n=Ae();if(!n.ok){K(n);return}let r=Math.max(1,window.devicePixelRatio||1),i=et(t);await Lt();let a;try{a=await $e(e,r)}finally{tt(i)}if(!a.ok){D(a.message||`截图失败`,`error`);return}let o={url:a.dataUrl,originalSrc:window.location.href,fileName:`image2-screenshot-${Date.now()}.png`,mimeType:`image/png`,byteSize:a.byteSize,naturalWidth:Math.round(e.width*r),naturalHeight:Math.round(e.height*r),renderedWidth:Math.round(e.width),renderedHeight:Math.round(e.height),dataUrl:a.dataUrl,renderedRect:{x:e.x,y:e.y,width:e.width,height:e.height,devicePixelRatio:r},captureFallback:`visible-region`};await vt({requestId:crypto.randomUUID(),source:`browser-extension`,capturedAt:new Date().toISOString(),extensionVersion:n.version,page:l(),image:o,domContext:{elementTagName:`screenshot-selection`,elementClasses:[],surroundingText:document.title,metaDescription:$(`description`),openGraphTitle:$(`og:title`),openGraphDescription:$(`og:description`),openGraphImage:$(`og:image`)},userAction:{modifier:`double-meta`,mouseButton:`screenshot`,clientX:Math.round(e.x+e.width/2),clientY:Math.round(e.y+e.height/2),rect:{x:e.x,y:e.y,width:e.width,height:e.height}}},{loadingMessage:`正在保存截图到 Image2...`,successMessage:`已保存截图到 Image2 灵感采集`})}async function $e(e,t){let n=await A({type:Pe,payload:{rect:e,devicePixelRatio:t,maxBytes:F}});return n.ok?jt(n.response)?n.response:{ok:!1,errorCode:`VISIBLE_CAPTURE_FAILED`,message:`截图响应无效`}:{ok:!1,errorCode:`VISIBLE_CAPTURE_FAILED`,message:n.message}}function et(e){e.classList.add(`is-hidden-for-capture`);let t=[M,Fe].map(e=>document.getElementById(e)).filter(e=>!!e).map(e=>({element:e,visibility:e.style.visibility}));for(let{element:e}of t)e.style.visibility=`hidden`;return t}function tt(e){for(let{element:t,visibility:n}of e)t.style.visibility=n}function W(e,t,n){if(e.type===`idle`){t.classList.remove(`is-visible`),n.classList.remove(`is-visible`);return}let r=e.type===`saving`?e.rect:It(e.startX,e.startY,e.currentX,e.currentY);t.classList.add(`is-visible`),t.style.left=`${r.x}px`,t.style.top=`${r.y}px`,t.style.width=`${r.width}px`,t.style.height=`${r.height}px`,n.classList.add(`is-visible`),n.textContent=`${Math.round(r.width)} x ${Math.round(r.height)}`,n.style.left=`${Math.min(r.x+8,window.innerWidth-110)}px`,n.style.top=`${Math.max(8,r.y-32)}px`}function nt(e){if(!U()||e.button!==0||e.pointerType===`touch`)return;let t=st(e);!t||!t.image.url||(z={pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,currentX:e.clientX,currentY:e.clientY,target:t,activated:!1})}function rt(e){if(!U())return;let t=z;if(!(!t||t.pointerId!==e.pointerId)){if(e.buttons===0){at();return}t.currentX=e.clientX,t.currentY=e.clientY,!t.activated&&ot(t)&&(t.activated=!0,B?.setState(`armed`)),t.activated&&B?.setState(B.isPointInsideDropTarget(e.clientX,e.clientY)?`over`:`armed`)}}function it(e){if(!U())return;let t=z;if(!(!t||t.pointerId!==e.pointerId)){if(z=null,!t.activated||!B?.isPointInsideDropTarget(e.clientX,e.clientY)){B?.reset();return}e.preventDefault(),e.stopPropagation(),G(t.target,{modifier:`none`,mouseButton:`drag`,clientX:Math.round(e.clientX),clientY:Math.round(e.clientY)})}}function at(){U()&&(z=null,B?.reset())}function ot(e){let t=e.currentX-e.startX,n=e.currentY-e.startY,r=Math.hypot(t,n)>Le,i=t>4&&Math.abs(t)>Math.abs(n)*.45;return r&&i}function st(e){if(ct(e.target))return null;let t=e.target instanceof Element?e.target:null;if(!t)return null;let n=lt(t);return!n||!ut(n.getBoundingClientRect(),e.clientX,e.clientY)?null:c({eventTarget:n,clientX:e.clientX,clientY:e.clientY})}function ct(e){return e instanceof Element?!!e.closest(Re):!0}function lt(e){if(e instanceof HTMLImageElement||e instanceof HTMLVideoElement)return e;let t=e.closest(`img, video`);if(t instanceof HTMLImageElement||t instanceof HTMLVideoElement)return t;let n=e.closest(`picture`);return n instanceof HTMLPictureElement?n.querySelector(`img`)??n:null}function ut(e,t,n){return t>=e.left&&t<=e.right&&n>=e.top&&n<=e.bottom}async function dt(e){if(!U())return;let t=null;if(!R)try{t=await ft(e)}catch(e){B?.setState(`error`),D(e instanceof Error?e.message:`无法读取拖拽素材`,`error`),window.setTimeout(()=>B?.reset(),1600);return}let n=R??t??c({eventTarget:e.target,clientX:e.clientX,clientY:e.clientY});if(!n||!n.image.url){D(`未识别到可采集素材`,`error`);return}await G(n,{modifier:`none`,mouseButton:`drag`,clientX:Math.round(e.clientX),clientY:Math.round(e.clientY)}),R=null}async function ft(e){let t=await pt(e.dataTransfer);if(t)return t;let n=[mt(e.dataTransfer?.getData(`text/html`)),gt(e.dataTransfer?.getData(`text/uri-list`)),gt(e.dataTransfer?.getData(`text/plain`))].filter(e=>!!e).find(e=>Y(e));return n?{image:{mediaType:Ft(n)?`video`:`image`,url:n,originalSrc:n,fileName:Bt(n),mimeType:Q(n)},domContext:_t(`drag-data`)}:null}async function pt(e){let t=Array.from(e?.files??[]).find(e=>e.type.startsWith(`image/`)||e.type.startsWith(`video/`));if(!t)return null;let n=t.type.startsWith(`video/`),r=n?I:F;if(t.size>r)throw Error(n?`视频过大，无法保存`:`图片过大，无法保存`);let i=await Mt(t);return{image:{mediaType:n?`video`:`image`,url:i,originalSrc:t.name,fileName:t.name||void 0,mimeType:t.type||Q(t.name),byteSize:t.size,dataUrl:i,captureFallback:`original-bytes`},domContext:_t(`drag-file`)}}function mt(e){if(e)try{let t=new DOMParser().parseFromString(e,`text/html`),n=t.querySelector(`img`),r=t.querySelector(`video`),i=t.querySelector(`picture source[srcset]`),a=Array.from(t.querySelectorAll(`video source[src]`)).map(e=>e.getAttribute(`src`));return[n?.getAttribute(`currentSrc`),n?.getAttribute(`src`),Z(n?.getAttribute(`srcset`)??null),Z(i?.getAttribute(`srcset`)??null),r?.getAttribute(`currentSrc`),r?.getAttribute(`src`),...a,ht(t)].filter(e=>!!e).find(e=>Y(e))}catch{return}}function ht(e){return Array.from(e.querySelectorAll(`a[href]`)).map(e=>e.getAttribute(`href`)??void 0).find(e=>Y(e))}function gt(e){if(e)return e.split(/\s+/).map(e=>e.trim()).find(e=>Y(e))}function _t(e){return{elementTagName:e,elementClasses:[],surroundingText:document.title,metaDescription:$(`description`),openGraphTitle:$(`og:title`),openGraphDescription:$(`og:description`),openGraphImage:$(`og:image`)}}async function G(e,t){let n=Ae();if(!n.ok){K(n);return}let r;try{r=await bt(e.image)}catch(e){B?.setState(`error`),D(e instanceof Error?e.message:`无法读取素材数据`,`error`);return}await vt({requestId:crypto.randomUUID(),source:`browser-extension`,capturedAt:new Date().toISOString(),extensionVersion:n.version,page:l(),image:r,domContext:e.domContext,userAction:t},{loadingMessage:`正在保存到 Image2...`,successMessage:`已保存到 Image2 灵感采集`,updateDropTab:!0})}async function vt(e,{loadingMessage:t,successMessage:n,updateDropTab:r=!1}){let i=k();if(!i.ok){K(i);return}r&&B?.setState(`saving`),D(t,`loading`);let a=await A({type:Me,payload:e});if(!a.ok){r&&B?.setState(`error`),K(a);return}let o=kt(a.response)?a.response:void 0;if(o?.ok){r&&(B?.setState(`success`),window.setTimeout(()=>B?.reset(),1600)),D(n,`success`);return}r&&B?.setState(`error`),D(yt(o),`error`)}function yt(e){if(e?.errorCode===`EXTENSION_CONTEXT_INVALIDATED`)return`插件刚刚更新或重载过，请刷新当前网页后再采集。`;if(e?.errorCode===`EXTENSION_RUNTIME_UNAVAILABLE`)return`Image2 插件运行环境不可用，请重载插件。`;if(e?.errorCode===`EXTENSION_MESSAGE_FAILED`)return e.message??`Image2 插件通信失败，请重载插件后重试。`;if(e?.errorCode===`NATIVE_HOST_ACCESS_FORBIDDEN`){let e=k();return`插件未授权连接 Image2。扩展 ID：${e.ok?e.extensionId:`无法读取`}。请打开插件弹窗复制修复命令。`}return e?.errorCode===`NATIVE_HOST_NOT_FOUND`?`未安装 Image2 本机桥接，请先完成插件连接`:e?.errorCode===`NATIVE_HOST_EXITED`?`Image2 本机桥接启动失败，请重新安装客户端`:e?.errorCode===`NATIVE_HOST_INVALID_RESPONSE`?`Image2 本机桥接响应异常，请重载插件后重试`:e?.errorCode===`NATIVE_HOST_COMMUNICATION_FAILED`?e.message??`Image2 本机桥接通信失败，请重试`:e?.errorCode===`IMAGE_TOO_LARGE`?`素材过大，无法保存`:e?.errorCode===`UNSUPPORTED_IMAGE`?`暂不支持该素材格式`:e?.message??`保存失败，请稍后重试`}function K(e){if(e.errorCode===`EXTENSION_CONTEXT_INVALIDATED`){D(e.message,`error`,{label:`刷新页面`,onClick:()=>window.location.reload()});return}D(e.message,`error`)}function q(e){Ue(t=>t.append(e))}async function bt(e){if(e.mediaType===`video`)return e.url.startsWith(`data:`)?xt(e):e;if(e.url.startsWith(`data:`))return xt(e);let t=await St(e);if(t)return t;let n=await Dt(e);if(n)return D(`原图读取失败，已保存可见画面`,`loading`),n;if(!e.url.startsWith(`blob:`))return e;throw Error(`无法读取素材数据，请刷新页面后重试`)}function xt(e){return{...e,dataUrl:e.url,captureFallback:`original-bytes`,byteSize:e.byteSize??Nt(e.url)}}async function St(e){return e.mediaType===`video`?null:e.url.startsWith(`blob:`)?Ct(e):e.url.startsWith(`http://`)||e.url.startsWith(`https://`)?await wt(e)??await Et(e):null}async function Ct(e){let t=await(await fetch(e.url)).blob(),n=e.mediaType===`video`||t.type.startsWith(`video/`),r=n?I:F;if(t.size>r)throw Error(n?`视频过大，无法保存`:`图片过大，无法保存`);return{...e,mediaType:n?`video`:e.mediaType,dataUrl:await Mt(t),mimeType:t.type||e.mimeType,byteSize:t.size,captureFallback:`original-bytes`}}async function wt(e){let t=Tt(e);if(!t||t.naturalWidth<=0||t.naturalHeight<=0)return null;try{let n=document.createElement(`canvas`);n.width=t.naturalWidth,n.height=t.naturalHeight;let r=n.getContext(`2d`);if(!r)return null;r.drawImage(t,0,0);let i=e.mimeType||`image/png`,a=n.toDataURL(i),o=Nt(a);if(o&&o>F)throw Error(`图片过大，无法保存`);return{...e,dataUrl:a,mimeType:i,byteSize:o,captureFallback:`original-bytes`}}catch{return null}}function Tt(e){let t=Array.from(document.images),n=new Set([e.url,e.currentSrc,e.originalSrc,...e.candidateUrls??[],Z(e.srcset??null)].filter(Boolean).map(e=>X(e)));return t.find(e=>!e.complete||e.naturalWidth<=0||e.naturalHeight<=0?!1:[e.currentSrc,e.src,Z(e.getAttribute(`srcset`))].filter(Boolean).map(e=>X(e)).some(e=>n.has(e)))}async function Et(e){let t=await A({type:Ne,payload:{urls:Ot(e),url:e.url,pageUrl:window.location.href,origin:window.location.origin,mimeType:e.mimeType,maxBytes:F}});return!t.ok||!At(t.response)||!t.response.ok?null:{...e,dataUrl:t.response.dataUrl,mimeType:t.response.mimeType,byteSize:t.response.byteSize,captureFallback:`original-bytes`}}async function Dt(e){if(!e.renderedRect)return null;let t=await A({type:Pe,payload:{rect:{x:e.renderedRect.x,y:e.renderedRect.y,width:e.renderedRect.width,height:e.renderedRect.height},devicePixelRatio:e.renderedRect.devicePixelRatio,maxBytes:F}});return!t.ok||!jt(t.response)||!t.response.ok?null:{...e,dataUrl:t.response.dataUrl,mimeType:t.response.mimeType,byteSize:t.response.byteSize,captureFallback:`visible-region`}}function Ot(e){return Array.from(new Set([...e.candidateUrls??[],e.url,e.currentSrc,e.originalSrc,Z(e.srcset??null)].filter(Boolean).map(e=>X(e))))}function kt(e){return!J(e)||typeof e.ok!=`boolean`?!1:`assetId`in e||`folderId`in e||`errorCode`in e||`message`in e||!(`dataUrl`in e)}function At(e){return!J(e)||typeof e.ok!=`boolean`?!1:`dataUrl`in e&&e.ok&&e.source===`fetch`||!e.ok&&(e.errorCode===`FETCH_FAILED`||e.errorCode===`UNSUPPORTED_IMAGE`||e.errorCode===`IMAGE_TOO_LARGE`)}function jt(e){return!J(e)||typeof e.ok!=`boolean`?!1:`dataUrl`in e&&e.ok&&e.source===`visible-region`||!e.ok&&(e.errorCode===`VISIBLE_CAPTURE_FAILED`||e.errorCode===`IMAGE_TOO_LARGE`)}function J(e){return typeof e==`object`&&!!e}function Mt(e){return new Promise((t,n)=>{let r=new FileReader;r.addEventListener(`load`,()=>{if(typeof r.result==`string`){t(r.result);return}n(Error(`无法读取图片数据`))}),r.addEventListener(`error`,()=>n(r.error)),r.readAsDataURL(e)})}function Nt(e){let t=e.split(`,`,2)[1];if(t)return Math.floor(t.length*3/4)}function Pt(e){if(!e)return!1;try{let t=new URL(e,window.location.href);return t.protocol===`http:`||t.protocol===`https:`||t.protocol===`data:`||t.protocol===`blob:`}catch{return!1}}function Y(e){return Pt(e)||Ft(e)}function Ft(e){if(!e)return!1;if(Q(e)?.startsWith(`video/`))return!0;try{let t=new URL(e,window.location.href);return(t.protocol===`http:`||t.protocol===`https:`||t.protocol===`data:`||t.protocol===`blob:`)&&/(^|[/?&=._-])(mp4|webm|mov|m4v|ogv)([/?&=._-]|$)/i.test(t.href)}catch{return!1}}function X(e){try{return new URL(e,window.location.href).href}catch{return e}}function It(e,t,n,r){let i=Math.max(0,Math.min(e,n)),a=Math.max(0,Math.min(t,r)),o=Math.min(window.innerWidth,Math.max(e,n)),s=Math.min(window.innerHeight,Math.max(t,r));return{x:i,y:a,width:Math.max(0,o-i),height:Math.max(0,s-a)}}function Lt(){return new Promise(e=>{window.requestAnimationFrame(()=>e())})}function Rt(e){return e.key===`Meta`||e.code===`MetaLeft`||e.code===`MetaRight`}function zt(e){if(!(e instanceof Element))return!1;let t=e.closest(`input, textarea, select, [contenteditable]`);return t?t instanceof HTMLElement?t.contentEditable!==`false`:!0:!1}function Z(e){if(e)return e.split(`,`).map(e=>e.trim().split(/\s+/)[0]).filter(Boolean).at(-1)}function Bt(e){if(!(!e||e.startsWith(`data:`)))try{return new URL(e,window.location.href).pathname.split(`/`).filter(Boolean).at(-1)||void 0}catch{return}}function Q(e){if(!e)return;if(e.startsWith(`data:`))return/^data:([^;,]+)/.exec(e)?.[1];let t=e.toLowerCase();if(t.endsWith(`.jpg`)||t.endsWith(`.jpeg`))return`image/jpeg`;if(t.endsWith(`.png`))return`image/png`;if(t.endsWith(`.webp`))return`image/webp`;if(t.endsWith(`.gif`))return`image/gif`;if(t.endsWith(`.avif`))return`image/avif`;if(t.endsWith(`.mp4`)||t.endsWith(`.m4v`))return`video/mp4`;if(t.endsWith(`.webm`))return`video/webm`;if(t.endsWith(`.mov`))return`video/quicktime`;if(t.endsWith(`.ogv`)||t.endsWith(`.ogg`))return`video/ogg`}function $(e){let t=e.startsWith(`og:`)?`meta[property="${CSS.escape(e)}"]`:`meta[name="${CSS.escape(e)}"]`;return document.querySelector(t)?.getAttribute(`content`)??void 0}})();