<template>
  <button class="menu-btn" :class="color" @click="$emit('click')">
    {{ label }}
  </button>
</template>

<script setup>
defineProps({
  label: { type: String, required: true },
  color: { type: String, default: 'green' },
})

defineEmits(['click'])
</script>
