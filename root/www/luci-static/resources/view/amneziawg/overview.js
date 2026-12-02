'use strict';
'require view';
'require fs';
'require ui';

var MANAGE = '/usr/sbin/awg-manage';

function run(args) {
	return fs.exec(MANAGE, args).then(function(r) {
		return (r && r.stdout) ? r.stdout : '';
	}).catch(function() { return ''; });
}

function kv(txt) {
	var o = {};
	(txt || '').split(/\r?\n/).forEach(function(l) {
		var m = l.match(/^([A-Za-z0-9_]+)=(.*)$/);
		if (m) o[m[1]] = m[2];
	});
	return o;
}

function bytes(n) {
	n = parseInt(n, 10) || 0;
	if (n < 1024) return n + ' B';
	if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
	if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
	return (n / 1073741824).toFixed(2) + ' GB';
}

function since(ts) {
	ts = parseInt(ts, 10) || 0;
	if (!ts) return '从未连接';
	var d = Math.max(0, Math.floor(Date.now() / 1000) - ts);
	if (d < 60) return d + ' 秒前';
	if (d < 3600) return Math.floor(d / 60) + ' 分钟前';
	if (d < 86400) return Math.floor(d / 3600) + ' 小时前';
	return Math.floor(d / 86400) + ' 天前';
}

function act(args, reload) {
	return run(args).then(function(out) {
		if (out) ui.addNotification(null, E('p', {}, out.trim()));
		if (reload) window.setTimeout(function() { location.reload(); }, 700);
	});
}

function doShow(id) {
	var mode = 'full';
	var img = E('img', {
		style: 'width:260px;height:260px;background:#fff;padding:8px;border:1px solid #ddd;display:block;margin:10px auto'
	});
	var ta = E('textarea', {
		readonly: 'readonly', rows: 20,
		style: 'width:100%;font-family:monospace;font-size:12px;margin-top:10px'
	});

	function loadConf() {
		return Promise.all([ run([ 'conf', id, mode ]), run([ 'qr', id, mode ]) ]).then(function(r) {
			img.setAttribute('src', 'data:image/svg+xml;base64,' + (r[1] || '').trim());
			ta.value = (r[0] || '').trim();
		});
	}

	var sel = E('select', {
		'class': 'cbi-input-select',
		change: function(ev) {
			mode = ev.target.value;
			run([ 'route', id, mode ]).then(function() { return loadConf(); });
		}
	}, [
		E('option', { value: 'full', selected: 'selected' }, '全部流量走家里代理（全局）'),
		E('option', { value: 'split' }, '只访问家里网段（分流）')
	]);

	var body = E('div', {}, [
		E('div', { 'class': 'cbi-value' }, [
			E('label', { 'class': 'cbi-value-title' }, '路由模式'),
			E('div', { 'class': 'cbi-value-field' }, [
				sel,
				E('div', { 'class': 'cbi-value-description' }, '全局 = 手机所有流量从家里出去（经家里的 OpenClash 分流）；分流 = 只走 192.168.50.0/24')
			])
		]),
		img,
		E('p', { 'class': 'cbi-value-description', style: 'text-align:center' }, '手机装 AmneziaVPN，用「从二维码导入」扫描'),
		ta,
		E('div', { 'class': 'right', style: 'margin-top:10px' }, E('button', {
			'class': 'cbi-button', click: function() { ui.hideModal(); }
		}, '关闭'))
	]);

	return loadConf().then(function() { ui.showModal('设备配置 — ' + id, [ body ]); });
}

return view.extend({
	load: function() {
		return Promise.all([ run([ 'status' ]), run([ 'peers' ]) ]);
	},

	render: function(data) {
		var st = kv(data[0]);
		var peers = [];

		(data[1] || '').split(/\r?\n/).forEach(function(l) {
			var p = l.split('|');
			if (p.length < 7) return;
			peers.push({ id: p[0], name: p[1], ip: p[2], hs: p[3], rx: p[4], tx: p[5], en: p[6] === '1', route: (p[7] || 'full') });
		});

		var up = (st.state === 'up');

		var statusTable = E('table', { 'class': 'table' }, [
			[ '运行状态', E('strong', { style: 'color:' + (up ? '#2e7d32' : '#c62828') }, up ? '运行中' : '已停止') ],
			[ '接口 / 地址', st.addr || '-' ],
			[ '监听端口', (st.port || '-') + ' / UDP' ],
			[ 'MTU', st.mtu || '-' ],
			[ '服务端公钥', E('code', { style: 'word-break:break-all' }, st.pubkey || '-') ],
			[ '混淆参数', E('code', {}, 'Jc=' + st.jc + ' Jmin=' + st.jmin + ' Jmax=' + st.jmax +
				' | S1=' + st.s1 + ' S2=' + st.s2 +
				' | H1=' + st.h1 + ' H2=' + st.h2 + ' H3=' + st.h3 + ' H4=' + st.h4) ],
			[ '设备数', String(peers.length) ]
		].map(function(r) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td', style: 'width:28%' }, r[0]),
				E('td', { 'class': 'td' }, r[1])
			]);
		}));

		var rows = peers.map(function(p) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td' }, [ p.name, p.en ? '' : E('span', { style: 'color:#c62828' }, ' (已停用)') ]),
				E('td', { 'class': 'td' }, p.ip + '/32'),
				E('td', { 'class': 'td' }, E('strong', { style: 'color:' + (p.route === 'full' ? '#1565c0' : '#6d4c41') }, p.route === 'full' ? '全局' : '分流')),
				E('td', { 'class': 'td' }, since(p.hs)),
				E('td', { 'class': 'td' }, bytes(p.rx)),
				E('td', { 'class': 'td' }, bytes(p.tx)),
				E('td', { 'class': 'td', style: 'white-space:nowrap' }, [
					E('button', { 'class': 'cbi-button cbi-button-action', click: function() { doShow(p.id); } }, '配置 / 二维码'),
					' ',
					E('button', { 'class': 'cbi-button', click: function() { act([ 'toggle', p.id ], true); } }, p.en ? '停用' : '启用'),
					' ',
					E('button', { 'class': 'cbi-button cbi-button-remove', click: function() {
						if (confirm('确定删除设备 ' + p.name + ' ？')) act([ 'del', p.id ], true);
					} }, '删除')
				])
			]);
		});

		if (!rows.length)
			rows.push(E('tr', { 'class': 'tr' }, E('td', { 'class': 'td', colspan: 7 }, E('em', {}, '暂无设备，用下面的表单添加'))));

		var nameInput = E('input', { type: 'text', 'class': 'cbi-input-text', placeholder: 'phone / laptop', maxlength: 24, style: 'width:240px' });
		var routeSel = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { value: 'full' }, '全局 —— 手机所有流量从家里走代理'),
			E('option', { value: 'split' }, '分流 —— 只访问家里 NAS/内网')
		]);

		return E([
			E('h2', {}, 'AmneziaWG'),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '服务状态'),
				E('div', { 'class': 'cbi-section-node' }, [
					statusTable,
					E('div', { style: 'margin-top:12px' }, [
						E('button', { 'class': 'cbi-button cbi-button-apply', click: function() { act([ 'restart' ], true); } }, '重启服务'),
						' ',
						E('button', { 'class': 'cbi-button', click: function() { act([ up ? 'stop' : 'start' ], true); } }, up ? '停止' : '启动')
					])
				])
			]),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '设备列表'),
				E('div', { 'class': 'cbi-section-node' }, E('table', { 'class': 'table' }, [
					E('thead', {}, E('tr', { 'class': 'tr' }, [
						E('th', { 'class': 'th' }, '名称'), E('th', { 'class': 'th' }, 'IP 地址'),
						E('th', { 'class': 'th' }, '模式'),
						E('th', { 'class': 'th' }, '最近握手'), E('th', { 'class': 'th' }, '接收'),
						E('th', { 'class': 'th' }, '发送'), E('th', { 'class': 'th' }, '操作')
					])),
					E('tbody', {}, rows)
				]))
			]),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '添加设备'),
				E('div', { 'class': 'cbi-section-node' }, [
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, '设备名称'),
						E('div', { 'class': 'cbi-value-field' }, [
							nameInput,
							E('div', { 'class': 'cbi-value-description' }, '仅字母、数字、下划线、短横线；IP 自动分配，密钥自动生成。')
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, '用途'),
						E('div', { 'class': 'cbi-value-field' }, [
							routeSel,
							E('div', { 'class': 'cbi-value-description' }, '全局：出门在外等于用家里网络（含 OpenClash 分流）；分流：只打通家里内网，其他流量走手机自己的网。')
						])
					]),
					E('div', { 'class': 'right' }, E('button', {
						'class': 'cbi-button cbi-button-add',
						click: function() {
							var n = (nameInput.value || '').trim();
							if (n) act([ 'add', n, routeSel.value ], true);
						}
					}, '添加并生成配置'))
				])
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
