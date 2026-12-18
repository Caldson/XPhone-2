// Region check: show a Chinese notice for visitors from mainland China.
(function () {
	if (navigator.language !== 'zh-CN') return;

	document.title = "XPhone 2 在中国大陆暂时无法使用";

	var t1 = document.getElementById('1');
	var t2 = document.getElementById('2');
	var t3 = document.getElementById('3');
	var t4 = document.getElementById('4');

	if (t1) t1.innerText = "XPhone 2 在中国大陆暂时无法使用";
	if (t2) t2.innerText = "很抱歉，XPhone 2 目前属于开发状态，为了保证良好的品质，XPhone 2 在中国大陆暂时无法使用。";
	if (t3) t3.innerText = "如果您需要使用XPhone 2，请将浏览器语言切换为非中文（简体，中国）即可访问。";
	if (t4) t4.innerText = "XPhone 2 正式版将在2027年1月10日发售。";

	// Build the 5th paragraph with an inline link.
	var five = document.createElement('p');
	five.id = "5";
	five.style.display = "inline-flex";
	five.appendChild(
		document.createTextNode("XPhone 2 开发者版将在2026年12月25日发售，")
	);

	var developerversion = document.createElement('a');
	developerversion.href = "giftlink_github.html";
	developerversion.innerText = "点我进入开发者版主页。";
	five.appendChild(developerversion);
	five.appendChild(
		document.createTextNode("开发者版在中国大陆将正常发售。")
	);

	document.body.appendChild(five);
})();