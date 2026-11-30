(() => {
    const shops = window.coffeeShops;
    const xiamenShops = shops.filter(shop => shop.city === '厦门');
    const otherShops = shops.filter(shop => shop.city !== '厦门');
    const mapElement = document.getElementById('xiamen-coffee-map');
    const xiamenList = document.getElementById('coffee-xiamen-list');
    const otherList = document.getElementById('coffee-other-list');
    const reset = document.getElementById('coffee-map-reset');
    const leaflet = window.L;

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function shopItem(shop, label, onSelect) {
        const item = element('li');
        const card = element(onSelect ? 'button' : 'div', 'coffee-shop');
        if (onSelect) {
            card.type = 'button';
            card.setAttribute('aria-pressed', 'false');
            card.addEventListener('click', onSelect);
        }
        const index = element('span', 'coffee-shop-index', label);
        index.setAttribute('aria-hidden', 'true');
        const details = element('span');
        const address = shop.address || '地址待确认';
        details.append(
            element('strong', 'coffee-shop-name', shop.name),
            element('span', 'coffee-shop-address', shop.city === '厦门' ? address : `${shop.city} · ${address}`)
        );
        card.append(index, details);
        item.append(card);
        return { item, card };
    }

    function shopPopup(shop) {
        const popup = element('div', 'coffee-popup');
        const query = new URLSearchParams({
            keyword: shop.name,
            city: '350200',
            view: 'map',
            callnative: '0'
        });
        const directions = element('a', '', '在高德地图查找');
        directions.href = `https://uri.amap.com/search?${query}`;
        directions.target = '_blank';
        directions.rel = 'noopener';
        popup.append(
            element('strong', '', shop.name),
            element('span', '', shop.address),
            element('small', '', shop.locationReference || (shop.approximate ? '图钉为门店附近位置' : '')),
            directions
        );
        return popup;
    }

    document.getElementById('coffee-xiamen-count').textContent = `${xiamenShops.length} 家探店记录`;
    for (const shop of otherShops) {
        otherList.append(shopItem(shop, '☕').item);
    }
    otherList.hidden = otherShops.length === 0;
    document.getElementById('coffee-other-empty').hidden = !otherList.hidden;

    if (!leaflet || !window.xiamenGeography) {
        mapElement.classList.add('coffee-map-unavailable');
        mapElement.textContent = '暂时无法显示地图，可在店铺清单查看地址。';
        for (const shop of xiamenShops) xiamenList.append(shopItem(shop, '☕').item);
        return;
    }

    const overview = leaflet.latLngBounds([[24.424, 118.047], [24.545, 118.176]]);
    for (const shop of xiamenShops) {
        if (shop.coordinates) overview.extend(shop.coordinates);
    }
    const map = leaflet.map(mapElement, {
        minZoom: 11,
        maxZoom: 18,
        zoomSnap: 0.25,
        scrollWheelZoom: false,
        zoomControl: false,
        attributionControl: false,
        fadeAnimation: false,
        zoomAnimation: false
    });
    leaflet.control.zoom({ zoomInTitle: '放大地图', zoomOutTitle: '缩小地图' }).addTo(map);
    leaflet.control.attribution({ prefix: false }).addTo(map);
    leaflet.geoJSON(window.xiamenGeography, {
        attribution: window.xiamenGeographyAttribution,
        interactive: false,
        style(feature) {
            switch (feature.properties.kind) {
                case 'road':
                    return { color: '#b9ac9a', weight: 1.1, opacity: 0.72 };
                case 'water':
                    return { fillColor: '#d7e9e8', fillOpacity: 1, color: '#a8c5c0', weight: 1 };
                default:
                    return { fillColor: '#f8f0e2', fillOpacity: 1, color: '#a8c5c0', weight: 1 };
            }
        }
    }).addTo(map);

    const places = [
        ['厦门岛', [24.5135, 118.1415]],
        ['海沧', [24.4934, 118.034]],
        ['鼓浪屿', [24.447, 118.064]],
        ['筼筜湖', [24.480, 118.093]]
    ];
    for (const [name, coordinates] of places) {
        leaflet.tooltip({ permanent: true, direction: 'center', className: 'coffee-place' })
            .setLatLng(coordinates).setContent(name).addTo(map);
    }

    const markerEntries = [];
    const markerOffsets = [
        [0, 0], [36, 0], [-36, 0], [0, 36], [0, -36],
        [36, 36], [-36, -36], [36, -36], [-36, 36]
    ];

    // Separate nearby pins at low zoom and draw a short line back to the actual map point.
    function positionMarkers() {
        const placed = [];
        for (const { shop, marker, line } of markerEntries) {
            const point = map.project(shop.coordinates);
            const position = markerOffsets.map(offset => point.add(offset))
                .find(candidate => placed.every(previous => previous.distanceTo(candidate) >= 34)) || point;
            placed.push(position);
            const displayed = map.unproject(position);
            marker.setLatLng(displayed);
            line.setLatLngs(position.equals(point) ? [] : [shop.coordinates, displayed]);
        }
    }

    function showOverview() {
        map.closePopup();
        map.fitBounds(overview, { padding: [24, 24], animate: false });
    }

    showOverview();
    for (const shop of xiamenShops) {
        if (!shop.coordinates) {
            xiamenList.append(shopItem(shop, '☕').item);
            continue;
        }
        const number = String(markerEntries.length + 1);
        const icon = leaflet.divIcon({
            className: 'coffee-pin',
            html: element('span', '', number),
            iconSize: [30, 30],
            iconAnchor: [15, 15],
            popupAnchor: [0, -12]
        });
        const marker = leaflet.marker(shop.coordinates, { icon, title: shop.name }).addTo(map);
        marker.getElement().setAttribute('aria-label', shop.name);
        marker.bindPopup(shopPopup(shop), { maxWidth: 230 });
        const line = leaflet.polyline([], { color: '#935038', weight: 1.5, interactive: false }).addTo(map);
        const { item, card } = shopItem(shop, number, () => {
            mapElement.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            map.setView(shop.coordinates, Math.max(map.getZoom(), 16), { animate: false });
            marker.openPopup();
        });
        marker.on('popupopen', () => {
            card.setAttribute('aria-pressed', 'true');
            marker.getElement().classList.add('is-active');
        });
        marker.on('popupclose', () => {
            card.setAttribute('aria-pressed', 'false');
            marker.getElement().classList.remove('is-active');
        });
        markerEntries.push({ shop, marker, line });
        xiamenList.append(item);
    }
    positionMarkers();
    map.on('zoomend', positionMarkers);
    reset.addEventListener('click', showOverview);
    reset.hidden = false;
})();
