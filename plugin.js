const config = {
  name: "windy-plugin-wind-compass-ios",
  version: "1.0.0",
  icon: "🧭",
  title: "Wind Compass Pro",
  description: "实时风向指南针 - 户外活动必备",
  author: "iPhone User",
  desktopUI: "rhpane",
  desktopWidth: 380,
  mobileUI: "fullscreen",
  listenToSingleclick: true,
};

export default config;

let marker, circle;
let lat = null, lon = null;

export const onopen = (params) => {
  if (params && params.lat && params.lon) {
    selectLocation({ lat: parseFloat(params.lat), lon: parseFloat(params.lon) });
  } else {
    tryLocate();
  }
};

export const onmount = (el) => {
  el.innerHTML = `
    <div class="plugin__mobile-header">🧭 Wind Compass Pro</div>
    <section class="plugin__content" style="padding:15px;color:#d6e2f2;font-family:sans-serif;">
      <div id="wc-state" style="padding:30px 10px;text-align:center;color:#9fb4d4;">正在初始化...</div>
      <div id="wc-compass" style="display:none;text-align:center;">
        <div style="position:relative;width:220px;height:220px;margin:12px auto;border-radius:50%;background:radial-gradient(circle at 50% 50%, #1a2740 0%, #0b1426 100%);box-shadow:inset 0 0 20px rgba(0,0,0,.6),0 4px 14px rgba(0,0,0,.4);border:2px solid #2a4068;">
          <div id="wc-rose" style="position:absolute;inset:12px;border-radius:50%;transition:transform .6s cubic-bezier(.22,1,.36,1);">
            <div style="position:absolute;top:6px;left:50%;transform:translateX(-50%);color:#ff5b6b;font-weight:600;">N</div>
            <div style="position:absolute;bottom:6px;left:50%;transform:translateX(-50%);color:#9fb4d4;font-weight:600;">S</div>
            <div style="position:absolute;right:8px;top:50%;transform:translateY(-50%);color:#9fb4d4;font-weight:600;">E</div>
            <div style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:#9fb4d4;font-weight:600;">W</div>
            <div id="wc-arrow" style="position:absolute;top:50%;left:50%;width:4px;height:90px;margin-left:-2px;margin-top:-90px;background:linear-gradient(180deg,#ff5b6b 0%,#ff5b6b 50%,#9fb4d4 50%,#9fb4d4 100%);transform-origin:50% 100%;border-radius:2px;"></div>
          </div>
          <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:80px;height:80px;border-radius:50%;background:#0b1426;border:2px solid #2a4068;display:flex;flex-direction:column;align-items:center;justify-content:center;">
            <div id="wc-dir" style="color:#ff5b6b;font-size:18px;font-weight:700;">-</div>
            <div id="wc-deg" style="color:#9fb4d4;font-size:12px;">0°</div>
          </div>
        </div>
        <div style="margin-top:8px;">
          <span id="wc-speed" style="font-size:32px;font-weight:700;color:#fff;">0.0</span>
          <span id="wc-unit" style="font-size:14px;color:#9fb4d4;margin-left:4px;">m/s</span>
        </div>
        <div id="wc-meta" style="margin-top:8px;padding:10px;background:rgba(255,255,255,.04);border-radius:6px;font-size:13px;line-height:1.8;"></div>
      </div>
      <div style="margin-top:14px;display:flex;gap:8px;">
        <button id="wc-btn-locate" style="flex:1;padding:12px;border:none;border-radius:8px;background:#ff5b6b;color:#fff;font-size:14px;font-weight:600;cursor:pointer;">📍 我的定位</button>
        <button id="wc-btn-refresh" style="flex:1;padding:12px;border:none;border-radius:8px;background:#2a4068;color:#fff;font-size:14px;font-weight:600;cursor:pointer;">🔄 刷新数据</button>
      </div>
    </section>
  `;

  // 绑定事件
  const singleclick = W.require('singleclick');
  singleclick.on(config.name, selectLocation);

  el.querySelector('#wc-btn-locate').onclick = tryLocate;
  el.querySelector('#wc-btn-refresh').onclick = fetchWind;
};

export const ondestroy = () => {
  const singleclick = W.require('singleclick');
  singleclick.off(config.name, selectLocation);
  clearMapFeatures();
};

function clearMapFeatures() {
  const map = W.require('map');
  if (marker) { marker.remove(); marker = null; }
  if (circle) { circle.remove(); circle = null; }
}

function selectLocation(latLon) {
  lat = latLon.lat;
  lon = latLon.lon;
  const map = W.require('map');
  
  clearMapFeatures();
  marker = L.marker([lat, lon]).addTo(map);
  circle = L.circle([lat, lon], { radius: 2000, color: "#ff5b6b", fillColor: "#ff5b6b", fillOpacity: 0.08, weight: 1 }).addTo(map);
  map.setView([lat, lon], 10);
  
  document.getElementById('wc-state').style.display = 'none';
  document.getElementById('wc-compass').style.display = 'block';
  
  fetchWind();
}

function tryLocate() {
  const state = document.getElementById('wc-state');
  if(state) {
    state.style.display = 'block';
    state.innerText = '正在获取 GPS 定位...';
  }
  const compass = document.getElementById('wc-compass');
  if(compass) compass.style.display = 'none';

  const geolocation = W.require('geolocation');
  geolocation.getGPSlocation().then(loc => {
    if (loc) selectLocation(loc);
    else if(state) state.innerText = '无法获取 GPS 位置，请点击地图选择';
  });
}

async function fetchWind() {
  if (lat == null || lon == null) return;
  const state = document.getElementById('wc-state');
  const compass = document.getElementById('wc-compass');
  if (state) {
    state.style.display = 'block';
    state.innerText = '正在获取风数据...';
  }
  if (compass) compass.style.display = 'none';

  try {
    const interpolator = await W.require('interpolator').getLatLonInterpolator();
    if (!interpolator) {
      if(state) state.innerText = '当前图层不支持，正在切换到风图层...';
      const store = W.require('store');
      if (store.get('overlay') !== 'wind') {
        store.set('overlay', 'wind');
        setTimeout(fetchWind, 2500); // 等待图层切换后重试
      }
      return;
    }
    
    const result = interpolator({ lat, lon });
    if (Array.isArray(result)) {
      const u = result[0] || 0;
      const v = result[1] || 0;
      // 计算风向和风速
      const dir = (270 - Math.atan2(v, u) * 180 / Math.PI) % 360;
      const speedRaw = Math.sqrt(u * u + v * v);
      
      const metrics = W.require('metrics');
      const speed = metrics.wind.convertValue(speedRaw);
      const unit = metrics.wind.unit;
      
      updateUI((dir + 360) % 360, speed, unit);
    } else {
      if(state) state.innerText = '该位置无数据，请点击地图其他位置';
    }
  } catch (e) {
    if(state) state.innerText = '数据获取失败，请重试';
  }
}

function updateUI(dir, speed, unit) {
  const state = document.getElementById('wc-state');
  const compass = document.getElementById('wc-compass');
  if (state) state.style.display = 'none';
  if (compass) compass.style.display = 'block';

  const rose = document.getElementById('wc-rose');
  const arrow = document.getElementById('wc-arrow');
  const dirEl = document.getElementById('wc-dir');
  const degEl = document.getElementById('wc-deg');
  const speedEl = document.getElementById('wc-speed');
  const unitEl = document.getElementById('wc-unit');
  const metaEl = document.getElementById('wc-meta');

  if (rose) rose.style.transform = `rotate(${-dir}deg)`;
  if (arrow) arrow.style.transform = `rotate(${dir}deg)`;
  
  const dirs = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
  if (dirEl) dirEl.innerText = dirs[Math.round(dir / 22.5) % 16];
  if (degEl) degEl.innerText = `${Math.round(dir)}°`;
  if (speedEl) speedEl.innerText = speed.toFixed(1);
  if (unitEl) unitEl.innerText = unit;
  if (metaEl) metaEl.innerHTML = `📍 坐标: ${lat.toFixed(3)}°, ${lon.toFixed(3)}°<br>🧭 风从 ${Math.round(dir)}° 方向吹来`;
}
