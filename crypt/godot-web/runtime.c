// Memory for Blood inside Godot's web build. `memalign` and `free` come from Godot's main module.
// Blood wants blocks aligned to 16 bytes, and Emscripten's `malloc` promises only 8.
#include <malloc.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define LOCAL __attribute__((visibility("hidden")))

LOCAL void *crypt_alloc(size_t size, size_t align) {
	return memalign(align < 16 ? 16 : align, size ? size : 1);
}

LOCAL void *malloc(size_t size) {
	return crypt_alloc(size, 16);
}

LOCAL void *calloc(size_t count, size_t size) {
	size_t total;
	if (__builtin_mul_overflow(count, size, &total)) return NULL;
	void *made = crypt_alloc(total, 16);
	if (made) memset(made, 0, total);
	return made;
}

LOCAL void *realloc(void *old, size_t size) {
	if (!old) return crypt_alloc(size, 16);
	size_t room = malloc_usable_size(old);
	if (size <= room && size >= room / 2) return old;
	void *made = crypt_alloc(size, 16);
	if (!made) return NULL;
	memcpy(made, old, size < room ? size : room);
	free(old);
	return made;
}

// The glue of godot-blood asks for this after a trap. In WebAssembly a trap stops the whole
// program, so nobody gets to read it.
LOCAL const char *blood_last_trap_msg(void) {
	return "";
}

// Blood has 64-bit numbers for the three pointers, but Godot's are 32-bit here, and wasm refuses
// a call when the types differ. cc.py gives Blood's function this other name.
uint8_t crypt_blood_init(uint64_t get_proc_address, uint64_t library, uint64_t initialization);

uint8_t godot_blood_init(void *get_proc_address, void *library, void *initialization) {
	return crypt_blood_init((uintptr_t)get_proc_address, (uintptr_t)library, (uintptr_t)initialization);
}
