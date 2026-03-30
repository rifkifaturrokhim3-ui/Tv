const API_KEY = 'nxtv_28278a7c58830007d00d9322ee89b5abeab2ab45'; // Ganti dengan key Anda
const BASE_URL = 'https://api-tv.saranadata.my.id';
const videoElement = document.getElementById('videoPlayer');
const embedElement = document.getElementById('embedPlayer');

let currentHls = null;
let currentShaka = null;

// 1. Fetch Channels
async function loadChannels(category = '', search = '') {
    let url = `${BASE_URL}/v1/channels`;
    if (category && category !== 'all') url = `${BASE_URL}/v1/channels/category/${category}`;
    if (search) url += `?search=${search}`;

    try {
        const res = await fetch(url, { headers: { 'x-api-key': API_KEY } });
        const result = await res.json();
        renderGrid(result.data);
    } catch (err) {
        console.error("Gagal memuat channel", err);
    }
}

// 2. Render UI Grid
function renderGrid(channels) {
    const grid = document.getElementById('channelGrid');
    grid.innerHTML = channels.map(ch => `
        <div class="channel-card bg-slate-800 p-4 rounded-xl cursor-pointer border border-white/5 hover:border-blue-500" 
             onclick="playStream('${ch.slug}')">
            <img src="${ch.logo || 'https://via.placeholder.com/150x100?text=No+Logo'}" class="h-12 mx-auto mb-3 object-contain">
            <h3 class="text-center text-sm font-medium truncate">${ch.name}</h3>
            <div class="mt-2 flex justify-center gap-1">
                ${ch.streams.map(s => `<span class="text-[10px] px-1 bg-slate-700 rounded uppercase">${s.stream_type}</span>`).join('')}
            </div>
        </div>
    `).join('');
}

// 3. Play Logic (HLS -> DASH Fallback)
async function playStream(slug) {
    // Scroll ke player
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('playerContainer').classList.remove('hidden');
    
    const res = await fetch(`${BASE_URL}/v1/channels/${slug}`, { headers: { 'x-api-key': API_KEY } });
    const { data } = await res.json();
    
    document.getElementById('nowPlayingTitle').innerText = data.name;
    
    // Prioritas: Cari HLS dulu
    const hlsStream = data.streams.find(s => s.stream_type === 'hls');
    const dashStream = data.streams.find(s => s.stream_type === 'dash');
    const embedStream = data.streams.find(s => s.stream_type === 'embed');

    resetPlayers();

    if (hlsStream) {
        initHLS(hlsStream.stream_url);
    } else if (dashStream) {
        initDash(dashStream.stream_url);
    } else if (embedStream) {
        initEmbed(embedStream.stream_url);
    }
}

function initHLS(url) {
    videoElement.classList.remove('hidden');
    if (Hls.isSupported()) {
        currentHls = new Hls({ xhrSetup: xhr => xhr.setRequestHeader('x-api-key', API_KEY) });
        currentHls.loadSource(BASE_URL + url);
        currentHls.attachMedia(videoElement);
        videoElement.play();
    }
}

async function initDash(url) {
    videoElement.classList.remove('hidden');
    const info = await fetch(BASE_URL + url, { headers: { 'x-api-key': API_KEY } }).then(r => r.json());
    
    currentShaka = new shaka.Player(videoElement);
    if (info.drm_key) {
        const [kid, key] = info.drm_key.split(':');
        currentShaka.configure({ drm: { clearKeys: { [kid]: key } } });
    }
    
    currentShaka.getNetworkingEngine().registerRequestFilter((type, req) => {
        req.headers['x-api-key'] = API_KEY;
    });

    try {
        await currentShaka.load(BASE_URL + info.stream_url);
        videoElement.play();
    } catch (e) {
        console.error("DASH Error, fallback?", e);
    }
}

function initEmbed(url) {
    videoElement.classList.add('hidden');
    embedElement.classList.remove('hidden');
    fetch(BASE_URL + url, { headers: { 'x-api-key': API_KEY } })
        .then(r => r.json())
        .then(res => { embedElement.src = res.embed_url; });
}

function resetPlayers() {
    if (currentHls) currentHls.destroy();
    if (currentShaka) currentShaka.destroy();
    videoElement.pause();
    videoElement.src = "";
    embedElement.classList.add('hidden');
    embedElement.src = "";
}

function closePlayer() {
    resetPlayers();
    document.getElementById('playerContainer').classList.add('hidden');
}

// Event Listeners
document.querySelectorAll('#categoryList li').forEach(li => {
    li.addEventListener('click', () => loadChannels(li.dataset.cat));
});

document.getElementById('searchInput').addEventListener('input', (e) => {
    loadChannels('', e.target.value);
});

// Initial Load
loadChannels();
