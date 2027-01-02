// A dark sky with a few stars.
shader_type sky;

uniform float gain = 1.0;

float noise(vec3 p) {
	return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55);
}

void sky() {
	vec3 low = vec3(0.02, 0.024, 0.055);
	vec3 high = vec3(0.003, 0.004, 0.013);
	COLOR = mix(low, high, smoothstep(0.0, 0.6, EYEDIR.y)) * gain;
	vec3 cell = floor(EYEDIR * 90.0);
	float here = length(fract(EYEDIR * 90.0) - 0.5);
	if (noise(cell) > 0.994) {
		COLOR += vec3(0.75, 0.82, 1.0) * smoothstep(0.35, 0.0, here) * noise(cell + 7.0);
	}
}
