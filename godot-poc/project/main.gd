# The only GDScript in the game: a HUD. The Orbits node and its maths are Blood.
extends Node2D

@onready var orbits: Orbits = $Orbits
@onready var hud: Label = $Hud


func _ready() -> void:
	orbits.lap.connect(_on_lap)
	_refresh("")


func _on_lap(moon: int, laps: int) -> void:
	_refresh("moon %d finished lap %d" % [moon + 1, laps])


func _refresh(last: String) -> void:
	hud.text = "laps: %d   speed: %.2f   (up/down: speed, R: reset)\n%s" % [orbits.total_laps, orbits.speed, last]


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.keycode:
			KEY_UP: orbits.speed = min(orbits.speed + 0.25, 4.0)
			KEY_DOWN: orbits.speed = max(orbits.speed - 0.25, 0.0)
			KEY_R: orbits.reset()
		_refresh("")
