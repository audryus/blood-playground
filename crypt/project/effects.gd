# Sounds and small bursts for what happens in the game.
extends Node3D

# what: [sound, volume in dB, pitch]
const SOUNDS := {
	"shot": ["weapon_change", -2.0, 1.5],
	"thud": ["fall", -10.0, 1.6],
	"hit": ["enemy_hurt", -6.0, 1.0],
	"crack": ["enemy_hurt", -3.0, 1.4],
	"kill": ["break", -4.0, 1.0],
	"headshot": ["break", 0.0, 1.3],
	"swing": ["enemy_attack", -12.0, 0.8],
	"rise": ["enemy_destroy", -14.0, 0.6],
	"hurt": ["enemy_hurt", 0.0, 0.6],
	"roll": ["jump_a", -10.0, 0.8],
	"potion": ["coin", -4.0, 0.8],
	"clear": ["coin", 0.0, 0.6],
}

# what: [number of bits, color, speed]
const BURSTS := {
	"thud": [6, Color(0.6, 0.58, 0.55), 1.8],
	"hit": [10, Color(0.92, 0.88, 0.75), 3.0],
	"crack": [16, Color(0.95, 0.9, 0.78), 4.0],
	"kill": [22, Color(0.92, 0.88, 0.75), 3.6],
	"headshot": [34, Color(1.0, 0.85, 0.55), 5.5],
	"rise": [26, Color(0.3, 0.27, 0.25), 2.6],
	"potion": [20, Color(0.4, 1.0, 0.5), 2.4],
}

var sounds := {}
var voices: Array[AudioStreamPlayer3D] = []  # used again and again, in turn
var turn := 0
var bit := BoxMesh.new()


func _ready() -> void:
	bit.size = Vector3.ONE * 0.07
	for row: Array in SOUNDS.values():
		sounds[row[0]] = load("res://assets/sounds/%s.ogg" % row[0])
	for i in 24:
		var voice := AudioStreamPlayer3D.new()
		voice.unit_size = 12.0
		add_child(voice)
		voices.append(voice)
	$"../Crypt".happened.connect(_on_happened)


func _on_happened(what: String, at: Vector3, _amount: int) -> void:
	if SOUNDS.has(what):
		_sound(SOUNDS[what], at)
	if BURSTS.has(what):
		_burst(BURSTS[what], at)


func _sound(row: Array, at: Vector3) -> void:
	var player := voices[turn]
	turn = (turn + 1) % voices.size()
	player.stream = sounds[row[0]]
	player.volume_db = row[1]
	player.pitch_scale = row[2] * randf_range(0.93, 1.07)
	player.global_position = at
	player.play()


func _burst(row: Array, at: Vector3) -> void:
	var burst := CPUParticles3D.new()
	var paint := StandardMaterial3D.new()
	paint.albedo_color = row[1]
	paint.emission_enabled = true
	paint.emission = row[1] * 0.35
	burst.mesh = bit
	burst.material_override = paint
	burst.amount = row[0]
	burst.one_shot = true
	burst.explosiveness = 1.0
	burst.lifetime = 0.7
	burst.direction = Vector3.UP
	burst.spread = 80.0
	burst.initial_velocity_min = row[2] * 0.4
	burst.initial_velocity_max = row[2]
	burst.gravity = Vector3(0, -9, 0)
	burst.scale_amount_min = 0.4
	burst.scale_amount_max = 1.2
	add_child(burst)
	burst.global_position = at
	burst.finished.connect(burst.queue_free)
	burst.emitting = true
