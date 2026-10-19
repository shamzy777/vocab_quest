// V5 Brick Reward & Builder - namespaced, client-only MVP storage and interactions.
const BrickRewards = (() => {
    const shapes = {
        one: [[0, 0]],
        two: [[0, 0], [1, 0]],
        three: [[0, 0], [1, 0], [2, 0]],
        square: [[0, 0], [1, 0], [0, 1], [1, 1]],
        l: [[0, 0], [0, 1], [1, 1]]
    };
    const shapeNames = Object.keys(shapes);
    const palette = ['#e35d4f', '#e3a72f', '#318c83', '#477bb3', '#b9679b'];
    const width = 12;
    const height = 10;

    const key = name => StorageService.key(`brick${name}`);
    const read = (name, fallback) => {
        try {
            const value = localStorage.getItem(key(name));
            return value === null ? fallback : JSON.parse(value);
        } catch (error) {
            console.warn(`無法讀取 ${key(name)}，改用預設值。`, error);
            return fallback;
        }
    };
    const write = (name, value) => localStorage.setItem(key(name), JSON.stringify(value));
    const today = () => new Date().toLocaleDateString();
    const rewardForStreak = streak => Math.floor(Math.max(1, Number(streak) || 1) / 10) + 1;
    const cellsFor = (brick, x, y) => shapes[brick.shape].map(([dx, dy]) => [x + dx, y + dy]);
    const isInside = cells => cells.every(([x, y]) => x >= 0 && x < width && y >= 0 && y < height);

    function claimDailyReward(date = today()) {
        const status = StorageService.getDailyStatus();
        if (!status.learnCompleted || !status.reviewCompleted) {
            return { granted: false, bricks: [], count: 0, reason: 'incomplete' };
        }
        if (localStorage.getItem(key('RewardDate')) === date) {
            return { granted: false, bricks: [], count: 0, reason: 'already-claimed' };
        }

        const count = rewardForStreak(StorageService.getStreak());
        const batchId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        const bricks = Array.from({ length: count }, (_, index) => ({
            id: `brick-${batchId}-${index}`,
            shape: shapeNames[Math.floor(Math.random() * shapeNames.length)],
            color: palette[Math.floor(Math.random() * palette.length)],
            earnedDate: date
        }));
        const inventory = read('Inventory', []);
        write('Inventory', [...inventory, ...bricks]);
        localStorage.setItem(key('RewardDate'), date);
        return { granted: true, bricks, count, streak: StorageService.getStreak(), date };
    }

    function getInventory() {
        return read('Inventory', []).filter(brick => brick && brick.id && shapes[brick.shape]);
    }

    function getBuild() {
        return read('Build', []).filter(item => item && item.brickId && Number.isInteger(item.x) && Number.isInteger(item.y));
    }

    function saveBuild(build) {
        write('Build', build);
        return build;
    }

    function placeBrick(brickId, x, y) {
        const brick = getInventory().find(item => item.id === brickId);
        if (!brick || !Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, reason: 'missing' };
        const build = getBuild();
        const cells = cellsFor(brick, x, y);
        if (!isInside(cells)) return { ok: false, reason: 'bounds' };
        const occupied = new Set();
        build.filter(item => item.brickId !== brickId).forEach(item => {
            const other = getInventory().find(candidate => candidate.id === item.brickId);
            if (other) cellsFor(other, item.x, item.y).forEach(([cx, cy]) => occupied.add(`${cx},${cy}`));
        });
        if (cells.some(([cx, cy]) => occupied.has(`${cx},${cy}`))) return { ok: false, reason: 'occupied' };
        const next = build.filter(item => item.brickId !== brickId);
        next.push({ brickId, x, y });
        saveBuild(next);
        return { ok: true, build: next };
    }

    function removeBrick(brickId) {
        const next = getBuild().filter(item => item.brickId !== brickId);
        saveBuild(next);
        return next;
    }

    function getUnplacedInventory() {
        const placed = new Set(getBuild().map(item => item.brickId));
        return getInventory().filter(brick => !placed.has(brick.id));
    }

    function updateHomeEntry() {
        const count = document.getElementById('brick-inventory-count');
        const badge = document.getElementById('brick-new-badge');
        if (count) count.textContent = getInventory().length;
        if (badge) badge.classList.toggle('hidden', localStorage.getItem(key('RewardDate')) !== today());
    }

    function brickMarkup(brick, compact = false) {
        const cells = shapes[brick.shape];
        const maxX = Math.max(...cells.map(([x]) => x));
        const maxY = Math.max(...cells.map(([, y]) => y));
        const segments = cells.map(([x, y]) => `<span class="brick-segment" style="grid-column:${x + 1};grid-row:${y + 1}"></span>`).join('');
        return `<span class="brick-visual ${compact ? 'is-compact' : ''}" style="--brick-color:${brick.color};--brick-cols:${maxX + 1};--brick-rows:${maxY + 1}">${segments}</span>`;
    }

    function renderReward(reward) {
        const panel = document.getElementById('brick-reward');
        const list = document.getElementById('brick-reward-list');
        const count = document.getElementById('brick-reward-count');
        if (!panel || !list) return;
        panel.classList.toggle('hidden', !reward.granted);
        if (!reward.granted) return;
        if (count) count.textContent = reward.count;
        list.innerHTML = reward.bricks.map(brick => `<span class="reward-brick" aria-label="${brick.shape} 積木">${brickMarkup(brick)}</span>`).join('');
        announceToScreenReader(`今日 Quest 完成！你獲得了 ${reward.count} 塊積木。`);
    }

    function renderBuilder() {
        const inventoryList = document.getElementById('brick-inventory-list');
        const placedList = document.getElementById('brick-placed-list');
        const canvas = document.getElementById('brick-canvas');
        const status = document.getElementById('brick-builder-status');
        if (!inventoryList || !placedList || !canvas) return;
        const inventory = getInventory();
        const build = getBuild();
        let selectedId = null;

        inventoryList.innerHTML = '';
        getUnplacedInventory().forEach(brick => {
            const button = document.createElement('button');
            button.className = 'brick-inventory-item';
            button.type = 'button';
            button.dataset.brickId = brick.id;
            button.innerHTML = `${brickMarkup(brick, true)}<span>${brick.shape === 'square' ? '2×2' : brick.shape === 'l' ? 'L 型' : `${shapes[brick.shape].length} 格`}</span>`;
            button.addEventListener('click', () => {
                selectedId = brick.id;
                inventoryList.querySelectorAll('.is-selected').forEach(item => item.classList.remove('is-selected'));
                button.classList.add('is-selected');
                if (status) status.textContent = '已選擇積木，點擊畫布上的格子放置。';
            });
            inventoryList.appendChild(button);
        });
        if (!inventoryList.children.length) inventoryList.innerHTML = '<p class="brick-empty">目前沒有可放置的積木。完成每日任務來獲得積木。</p>';

        placedList.innerHTML = '';
        build.forEach(item => {
            const brick = inventory.find(candidate => candidate.id === item.brickId);
            if (!brick) return;
            const row = document.createElement('div');
            row.className = 'brick-placed-item';
            row.innerHTML = `${brickMarkup(brick, true)}<span>位置 ${item.x + 1}, ${item.y + 1}</span><button type="button" class="brick-remove" aria-label="移除這塊積木">移除</button>`;
            row.addEventListener('click', event => {
                if (event.target.closest('.brick-remove')) return;
                selectedId = brick.id;
                if (status) status.textContent = '已選擇畫布積木，點擊新格子即可移動。';
            });
            row.querySelector('.brick-remove').addEventListener('click', () => {
                removeBrick(brick.id);
                renderBuilder();
            });
            placedList.appendChild(row);
        });
        if (!placedList.children.length) placedList.innerHTML = '<p class="brick-empty">作品還是空白的，先從左側選一塊。</p>';

        canvas.innerHTML = '';
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const cell = document.createElement('button');
                cell.type = 'button';
                cell.className = 'brick-cell';
                cell.dataset.x = x;
                cell.dataset.y = y;
                cell.setAttribute('aria-label', `畫布第 ${x + 1} 欄第 ${y + 1} 列`);
                cell.tabIndex = x === 0 && y === 0 ? 0 : -1;
                cell.addEventListener('click', () => {
                    if (!selectedId) {
                        if (status) status.textContent = '先選一塊積木，再點擊想放置的位置。';
                        return;
                    }
                    const result = placeBrick(selectedId, x, y);
                    if (result.ok) {
                        renderBuilder();
                        if (status) status.textContent = '積木已吸附到格子。';
                    } else if (status) {
                        status.textContent = result.reason === 'occupied' ? '這裡已有積木，請換一格。' : '這塊積木放不下，請換一格。';
                    }
                });
                cell.addEventListener('keydown', event => {
                    const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
                    if (moves[event.key]) {
                        event.preventDefault();
                        const [dx, dy] = moves[event.key];
                        const nextX = Math.max(0, Math.min(width - 1, x + dx));
                        const nextY = Math.max(0, Math.min(height - 1, y + dy));
                        canvas.querySelector(`.brick-cell[data-x="${nextX}"][data-y="${nextY}"]`)?.focus();
                    }
                });
                canvas.appendChild(cell);
            }
        }
        build.forEach(item => {
            const brick = inventory.find(candidate => candidate.id === item.brickId);
            if (!brick) return;
            cellsFor(brick, item.x, item.y).forEach(([x, y]) => {
                const cell = canvas.querySelector(`.brick-cell[data-x="${x}"][data-y="${y}"]`);
                if (!cell) return;
                cell.classList.add('is-occupied');
                cell.innerHTML = `<span class="brick-segment" style="--brick-color:${brick.color}" aria-label="已放置積木"></span>`;
            });
        });
    }

    function init() {
        const builderButton = document.getElementById('btn-brick-builder');
        if (builderButton) builderButton.addEventListener('click', () => {
            switchView('brick-builder-view');
            renderBuilder();
        });
        const rewardBuilderButton = document.getElementById('btn-reward-builder');
        if (rewardBuilderButton) rewardBuilderButton.addEventListener('click', () => {
            switchView('brick-builder-view');
            renderBuilder();
        });
        updateHomeEntry();
    }

    return {
        claimDailyReward,
        getInventory,
        getBuild,
        getUnplacedInventory,
        placeBrick,
        removeBrick,
        rewardForStreak,
        renderReward,
        renderBuilder,
        updateHomeEntry,
        init,
        shapes,
        width,
        height
    };
})();
