# Everything that is flat on the screen: crosshair, health, wave, messages.
extends CanvasLayer

const RED := Color(0.86, 0.2, 0.18)
const PALE := Color(0.93, 0.9, 0.82)

var crypt: Crypt
var cross := Control.new()
var bar := Control.new()
var flash := ColorRect.new()
var status := Label.new()
var big := Label.new()
var small := Label.new()
var help := Label.new()
var pause := ColorRect.new()
var mark := 0.0
var mark_head := false
var shown_health := 100.0
var message_time := 0.0


func _ready() -> void:
	crypt = $"../Crypt"
	crypt.happened.connect(_on_happened)
	flash.color = Color(0.7, 0.0, 0.0, 0.0)
	for item: Control in [flash, cross, bar, pause]:
		add_child(item)
		item.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		item.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cross.draw.connect(_draw_cross)
	bar.draw.connect(_draw_bar)
	pause.color = Color(0, 0, 0, 0.55)
	pause.visible = false
	var keys := "Click to play" if OS.has_feature("web") else "Click to play    Esc to quit"
	_label(pause, "Crypt Watch\n\n" + keys, 34, Control.PRESET_FULL_RECT)
	_setup(status, self, 24, Control.PRESET_TOP_WIDE)
	status.offset_top = 22
	_setup(big, self, 64, Control.PRESET_FULL_RECT)
	big.offset_bottom = -330
	_setup(small, self, 26, Control.PRESET_FULL_RECT)
	small.offset_bottom = -190
	_setup(help, self, 18, Control.PRESET_BOTTOM_WIDE)
	help.offset_top = -44
	help.text = "WASD move   Shift run   Space roll   Right mouse aim   Left mouse shoot   Q other shoulder"
	help.modulate.a = 0.75
	reset()
	move_child(pause, -1)


func _label(parent: Node, text: String, size: int, preset: Control.LayoutPreset) -> void:
	var label := Label.new()
	label.text = text
	_setup(label, parent, size, preset)


func _setup(label: Label, parent: Node, size: int, preset: Control.LayoutPreset) -> void:
	parent.add_child(label)
	label.set_anchors_and_offsets_preset(preset)
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", PALE)
	label.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	label.add_theme_constant_override("outline_size", 8)


func reset() -> void:
	shown_health = 100.0
	say("Get ready", "The dead will climb out of the floor", 3.0)


func say(title: String, text: String, seconds: float) -> void:
	big.text = title
	small.text = text
	message_time = seconds


func show_pause(on: bool) -> void:
	pause.visible = on


func _process(delta: float) -> void:
	if get_tree().paused:
		return
	mark = maxf(mark - delta * 4.0, 0.0)
	message_time -= delta
	var alpha := clampf(message_time * 2.0, 0.0, 1.0)
	big.modulate.a = alpha
	small.modulate.a = alpha
	help.modulate.a = 0.75 if crypt.wave <= 1 else 0.0
	flash.color.a = move_toward(flash.color.a, 0.0, delta * 0.9)
	shown_health = lerpf(shown_health, crypt.health, 1.0 - exp(-8.0 * delta))
	status.text = "Wave %d / 5     Skeletons %d     Kills %d" % [maxi(crypt.wave, 1), crypt.left, crypt.kills]
	cross.queue_redraw()
	bar.queue_redraw()


func _on_happened(what: String, _at: Vector3, amount: int) -> void:
	match what:
		"hit", "kill":
			mark = 1.0
			mark_head = false
		"crack", "headshot":
			mark = 1.0
			mark_head = true
		"hurt":
			flash.color.a = clampf(amount / 60.0, 0.2, 0.5)
		"wave":
			say("Wave %d" % amount, "", 2.0)
		"clear":
			say("Wave %d cleared" % amount, "A potion waits in the middle", 2.5)
		"won":
			say("The crypt is quiet", "%d kills, %d head shots, %d bolts    Press R to play again" % [crypt.kills, crypt.headshots, crypt.shots], INF)
		"lost":
			say("You died", "Wave %d, %d kills    Press R to try again" % [crypt.wave, crypt.kills], INF)


func _draw_cross() -> void:
	var middle := cross.size / 2.0
	var gap := lerpf(13.0, 5.0, crypt.zoom) + crypt.reload * 9.0
	for dir: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
		cross.draw_line(middle + dir * gap, middle + dir * (gap + 9.0), Color(0, 0, 0, 0.6), 4.0)
		cross.draw_line(middle + dir * gap, middle + dir * (gap + 9.0), PALE, 2.0)
	cross.draw_circle(middle, 1.5, PALE)
	# The ring closes while the crossbow reloads.
	if crypt.reload > 0.0:
		cross.draw_arc(middle, 26.0, -PI / 2.0, -PI / 2.0 + TAU * (1.0 - crypt.reload), 40, Color(PALE, 0.55), 2.0, true)
	if mark > 0.0:
		var color := Color(RED if mark_head else Color.WHITE, mark)
		for dir: Vector2 in [Vector2(1, 1), Vector2(1, -1), Vector2(-1, 1), Vector2(-1, -1)]:
			cross.draw_line(middle + dir * 8.0, middle + dir * (19.0 if mark_head else 15.0), color, 3.0)


func _draw_bar() -> void:
	var box := Rect2(36, bar.size.y - 62, 300, 22)
	bar.draw_rect(box.grow(4), Color(0, 0, 0, 0.6))
	bar.draw_rect(Rect2(box.position, Vector2(box.size.x * shown_health / 100.0, box.size.y)), Color(0.95, 0.75, 0.5))
	bar.draw_rect(Rect2(box.position, Vector2(box.size.x * crypt.health / 100.0, box.size.y)), RED)
	bar.draw_string(ThemeDB.fallback_font, box.position + Vector2(8, 17), str(crypt.health), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, PALE)
