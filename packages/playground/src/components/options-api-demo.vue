<template>
	<view>
		<view class="info-text">安装路由器后，选项式 API 可通过 <text style="color: #007aff">this.$Router</text> / <text style="color: #007aff">this.$Route</text> 访问，无需 useRouter / useRoute。小写 $router / $route 仅在未被占用时兼容注入。</view>
		<view class="code-block"> 当前路径（this.$Route.path）：{{ $Route.path }}\n当前标题（this.$Route.meta.title）：{{ $Route.meta.title || '-' }} </view>
		<view class="btn" @click="goDetail">this.$Router.push - 命名路由</view>
		<view class="btn btn-warn" @click="goAbout">this.$Router.push - TabBar 页面</view>
		<view class="code-block">
			// 选项式 API 全局属性（app.use(router) 时注入）\nthis.$Router.push({ name: 'pagesDetailDetail', query: { id: 'options' } })\n\nthis.$Router.replace({ name: 'pagesAboutAbout' })\n\n// 读取当前路由\nthis.$Route.path
			/ this.$Route.query / this.$Route.params
		</view>
	</view>
</template>

<script>
export default {
	name: 'OptionsApiDemo',
	methods: {
		/**
		 * 通过 $Router 全局属性推入详情页
		 */
		goDetail() {
			this.$Router.push({ name: 'pagesDetailDetail', query: { id: 'options-api' } })
		},

		/**
		 * 通过 $Router 全局属性导航到 TabBar 页面（自动 switchTab）
		 */
		goAbout() {
			this.$Router.push({ name: 'pagesAboutAbout' })
		}
	}
}
</script>
