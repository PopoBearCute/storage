/**
 * 團購意願系統 - 多角化管理師專業版
 * 邏輯：種子模式(僅分享) -> 集單模式(表態+進度)
 */

// --- 設定區 ---
const GAS_URL = 'https://script.google.com/macros/s/AKfycbw0Wi-vKinD_a7I5lVRZUvtoMeh2N13rsq3El22jSZfOnKTAANh50MsTvPXP7Ii5daT/exec';
const LIFF_ID = '2008798234-yXHoEXCb';

// 全域狀態
let cart = {};
let productsData = [];
let userProfile = null;
let currentWave = 'Sheet1';

async function main() {
    try {
        await liff.init({ liffId: LIFF_ID });
        if (!liff.isLoggedIn()) { liff.login(); return; }

        userProfile = await liff.getProfile();
        const context = liff.getContext();
        const urlParams = new URLSearchParams(window.location.search);

        // 核心參數
        currentWave = urlParams.get('wave') || 'Sheet1';
        const groupId = context?.groupId || context?.roomId || urlParams.get('groupId');
        const leaderIdFromUrl = urlParams.get('leaderId');

        // --- 模式判定邏輯 ---
        // 如果沒有 groupId 且沒有 leaderIdFromUrl，代表是您丟出的「種子連結」
        const isSeedMode = !groupId && !leaderIdFromUrl;

        if (isSeedMode) {
            renderSeedUI(currentWave);
        } else {
            // 進入消費者/集單模式：向後端抓取資料
            const finalGroupId = groupId || 'TEST_GROUP';
            loadConsumerData(currentWave, finalGroupId, userProfile.userId, leaderIdFromUrl);
        }
    } catch (e) {
        console.error(e);
        alert("系統啟動失敗，請重新整理或在 LINE 內開啟");
    }
}

/**
 * 模式一：團購主初次開啟的「種子模式」
 * 目的：隱藏商品，只給分享按鈕
 */
function renderSeedUI(wave) {
    document.getElementById('wave-title').innerText = `波段：${wave}`;
    document.getElementById('role-tag').innerText = '📢 您已取得開團權限';
    document.getElementById('role-tag').className = 'leader';

    // 隱藏不該出現的區塊
    document.getElementById('leader-board').style.display = 'none';
    document.getElementById('product-list').style.display = 'none';
    document.getElementById('footer').style.display = 'none';

    // 顯示 Seed Mode 專用區塊
    document.getElementById('seed-mode').style.display = 'flex';

    // 綁定 Seed Mode 分享按鈕
    const seedShareBtn = document.getElementById('btn-share-seed');
    seedShareBtn.onclick = async () => {
        const context = liff.getContext();
        const groupId = context?.groupId || context?.roomId || '';
        const shareUrl = `https://liff.line.me/${LIFF_ID}?wave=${currentWave}&leaderId=${userProfile.userId}&groupId=${groupId}`;
        if (liff.isApiAvailable('shareTargetPicker')) {
            await liff.shareTargetPicker([{
                "type": "flex",
                "altText": "🔥 集單開始：這團缺你一個！",
                "contents": {
                    "type": "bubble",
                    "body": {
                        "type": "box", "layout": "vertical", "contents": [
                            { "type": "text", "text": "差你一個就成團！登記預約", "weight": "bold", "size": "xl", "color": "#e44d26" },
                            { "type": "text", "text": "近來湊個單，團主就開團", "wrap": true, "size": "sm", "margin": "md" }
                        ]
                    },
                    "footer": {
                        "type": "box", "layout": "vertical", "contents": [
                            { "type": "button", "style": "primary", "color": "#00b900", "action": { "type": "uri", "label": "挑選商品，跟團報名", "uri": shareUrl } }
                        ]
                    }
                }
            }]);
        }
    };
}

/**
 * 模式二：正式集單資料載入
 */
async function loadConsumerData(wave, groupId, userId, leaderIdFromUrl) {
    try {
        const response = await fetch(`${GAS_URL}?wave=${wave}&groupId=${groupId}&userId=${userId}`);
        const resData = await response.json();

        if (resData.success) {
            productsData = resData.products;
            renderConsumerUI(resData, wave, leaderIdFromUrl, resData.voters || {});
        }
    } catch (e) {
        alert("資料載入失敗，請稍後再試");
    }
}

/**
 * 渲染集單模式 UI
 */
function renderConsumerUI(data, wave, leaderIdFromUrl, voters) {
    document.getElementById('wave-title').innerText = `波段：${wave}`;
    document.getElementById('btn-share').style.display = 'none';
    document.getElementById('btn-submit').style.display = 'block';
    document.getElementById('product-list').style.display = 'block';
    document.getElementById('seed-mode').style.display = 'none';
    document.getElementById('footer').style.display = 'block';

    // 身分標籤
    const roleTag = document.getElementById('role-tag');
    if (data.isLeader) {
        roleTag.innerText = '👑 您是本團負責人';
        roleTag.className = 'leader';
        document.getElementById('btn-share').style.display = 'block';
    } else {
        roleTag.innerText = '👤 你是團員';
        roleTag.className = '';
    }

    // 進度看板
    const board = document.getElementById('leader-board');
    if (board) {
        board.style.display = 'block';
        renderProgress(data.progress);
    }

    // 商品列表渲染（v0.app 風格）
    const listContainer = document.getElementById('product-list');
    listContainer.innerHTML = data.products.map((p, i) => {
        cart[p.name] = 0;
        const voterList = voters[p.name] || [];
        const hasVoters = voterList.length > 0;
        const isFeatured = i === 0;

        return `
            <div class="product-item ${isFeatured ? 'glass-card-featured' : 'glass-card'} card-hover">
                <div class="product-image-container">
                    <img src="${p.img}" alt="${p.name}">
                    ${isFeatured ? '<div class="featured-badge">今日主打</div>' : ''}
                </div>
                <div class="product-info">
                    <div class="product-details">
                        <h4 class="product-name">${p.name}</h4>
                        <p class="product-price">$${p.price}</p>
                        <p class="product-moq">門檻 ${p.moq} 份</p>
                    </div>
                    <div class="qty-control">
                        <button class="qty-btn" onclick="window.changeQty(${i}, -1)" ${cart[p.name] <= 0 ? 'disabled' : ''}>−</button>
                        <span class="qty-value" id="qty-box-${i}">0</span>
                        <button class="qty-btn qty-btn-plus" onclick="window.changeQty(${i}, 1)">+</button>
                    </div>
                </div>
                ${hasVoters ? `
                    <button class="voters-toggle" onclick="window.toggleVoters(${i})">
                        👥 ${voterList.length} 人跟團 <span id="voters-icon-${i}">▼</span>
                    </button>
                    <div id="voters-${i}" class="voters-list">
                        <div class="voters-list-inner">
                            ${voterList.map(v => `
                                <div class="voter-item">
                                    <span class="voter-name">• ${v.name}</span>
                                    <span class="voter-qty">x${v.qty}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');
}

// 數量與進度條渲染邏輯維持原樣 (由 renderProgress 處理)
function renderProgress(progress) {
    const progressList = document.getElementById('progress-list');
    if (!progress || progress.length === 0) {
        progressList.innerHTML = '<p class="text-center" style="color: var(--color-muted-fg); font-size: 14px; margin: 20px 0;">目前尚未有人表態</p>';
        return;
    }

    // 計算總登記數和已成團數
    const totalRegistrations = progress.reduce((sum, item) => sum + item.total, 0);
    const completedCount = progress.filter(item => {
        const prod = productsData.find(p => p.name === item.prodName);
        return prod && item.total >= prod.moq;
    }).length;

    progressList.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px;">
            <h3 style="display: flex; align-items: center; gap: 8px; margin: 0; font-size: 18px; font-weight: 700;">
                <span style="font-size: 24px;">📊</span> 團購進度
            </h3>
            <div style="display: flex; gap: 12px;">
                <div style="text-align: center; background: rgba(0,0,0,0.05); padding: 8px 12px; border-radius: 12px;">
                    <div style="font-size: 18px; font-weight: 700;">${totalRegistrations}</div>
                    <div style="font-size: 10px; color: var(--color-muted-fg);">總登記</div>
                </div>
                <div style="text-align: center; background: rgba(76, 175, 80, 0.1); padding: 8px 12px; border-radius: 12px;">
                    <div style="font-size: 18px; font-weight: 700; color: var(--color-primary);">${completedCount}</div>
                    <div style="font-size: 10px; color: var(--color-muted-fg);">已成團</div>
                </div>
            </div>
        </div>
        ${progress.map((item, index) => {
        const prod = productsData.find(p => p.name === item.prodName);
        const moq = prod ? prod.moq : 1;
        const percent = Math.min((item.total / moq) * 100, 100).toFixed(0);
        const isCompleted = item.total >= moq;
        const remaining = Math.max(0, moq - item.total);
        const isHot = index === 0 && !isCompleted;

        return `
                <div class="progress-item">
                    <div class="progress-header">
                        <span class="progress-name">
                            ${isHot ? '<span style="color: var(--color-accent); margin-right: 4px;">🔥</span>' : ''}
                            ${item.prodName}
                        </span>
                        <span class="progress-count" style="display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--color-muted-fg);">
                            ${isCompleted
                ? '<span style="background: rgba(76, 175, 80, 0.1); color: var(--color-primary); padding: 4px 8px; border-radius: 999px; font-weight: 600; font-size: 11px;">✓ 已成團</span>'
                : `<span style="display: flex; align-items: center; gap: 4px;"><span style="width: 6px; height: 6px; background: var(--color-muted-fg); border-radius: 50%; opacity: 0.5;"></span>還差 ${remaining} 份</span>`
            }
                        </span>
                    </div>
                    <div class="progress-bar-container">
                        <div class="progress-bar-fill ${isCompleted ? 'completed' : ''}" style="width: ${percent}%;"></div>
                        <span class="progress-bar-text">${item.total}/${moq}</span>
                    </div>
                </div>
            `;
    }).join('')}
    `;
}

window.changeQty = function (index, delta) {
    const name = productsData[index].name;
    cart[name] = (cart[name] || 0) + delta;
    if (cart[name] < 0) cart[name] = 0;
    document.getElementById(`qty-box-${index}`).innerText = cart[name];
};

// 提交表態：關鍵在於傳送 leaderId 以完成後端自動綁定
document.getElementById('btn-submit').addEventListener('click', async () => {
    const context = liff.getContext();
    const urlParams = new URLSearchParams(window.location.search);
    const groupId = context?.groupId || context?.roomId || urlParams.get('groupId') || 'TEST_GROUP';
    const leaderIdFromUrl = urlParams.get('leaderId'); // 來自圖卡的種子

    const itemsToSubmit = Object.keys(cart).filter(name => cart[name] > 0);
    if (itemsToSubmit.length === 0) { alert("請先選擇商品數量"); return; }

    const btn = document.getElementById('btn-submit');
    btn.innerText = '提交中...';
    btn.disabled = true;

    try {
        for (const name of itemsToSubmit) {
            await fetch(GAS_URL, {
                method: 'POST',
                body: JSON.stringify({
                    action: 'submit_intent',
                    wave: currentWave,
                    groupId: groupId,
                    userId: userProfile.userId,
                    userName: userProfile.displayName, // 新增 displayName
                    leaderId: leaderIdFromUrl, // 將種子傳回後端綁定
                    prodName: name,
                    qty: cart[name]
                })
            });
        }
        alert("提交成功！");
        location.reload();
    } catch (e) {
        alert("連線失敗");
        btn.disabled = false;
    }
});

// 分享按鈕：注入領隊身分作為種子
document.getElementById('btn-share').addEventListener('click', async () => {
    const context = liff.getContext();
    const groupId = context?.groupId || context?.roomId || '';
    const shareUrl = `https://liff.line.me/${LIFF_ID}?wave=${currentWave}&leaderId=${userProfile.userId}&groupId=${groupId}`;
    if (liff.isApiAvailable('shareTargetPicker')) {
        await liff.shareTargetPicker([{
            "type": "flex",
            "altText": "🔥 集單開始：這團缺你一個！",
            "contents": {
                "type": "bubble",
                "body": {
                    "type": "box", "layout": "vertical", "contents": [
                        { "type": "text", "text": "差你一個就成團！登記預約", "weight": "bold", "size": "xl", "color": "#e44d26" },
                        { "type": "text", "text": "近來湊個單，團主就開團", "wrap": true, "size": "sm", "margin": "md" }
                    ]
                },
                "footer": {
                    "type": "box", "layout": "vertical", "contents": [
                        { "type": "button", "style": "primary", "color": "#00b900", "action": { "type": "uri", "label": "挑選商品，跟團報名", "uri": shareUrl } }
                    ]
                }
            }
        }]);
    }
});

// Accordion 切換函數
window.toggleVoters = function (index) {
    const votersDiv = document.getElementById(`voters-${index}`);
    const icon = document.getElementById(`voters-icon-${index}`);
    if (votersDiv.classList.contains('expanded')) {
        votersDiv.classList.remove('expanded');
        if (icon) icon.innerText = '▼';
    } else {
        votersDiv.classList.add('expanded');
        if (icon) icon.innerText = '▲';
    }
};

main();
