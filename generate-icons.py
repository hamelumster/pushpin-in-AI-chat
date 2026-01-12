#!/usr/bin/env python3
"""
Icon generator for AI Chat Bookmarks extension
Generates 16x16, 48x48, and 128x128 icons
"""

from PIL import Image, ImageDraw
import os

def create_icon(size):
    """Create a bookmark icon of the specified size"""
    # Create image with transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Background gradient effect (simplified as solid color)
    background_color = (74, 144, 226, 255)  # #4a90e2
    
    # Draw rounded rectangle background
    radius = int(size * 0.15)
    draw.rounded_rectangle(
        [(0, 0), (size, size)],
        radius=radius,
        fill=background_color
    )
    
    # Draw bookmark shape
    bookmark_width = size * 0.4
    bookmark_height = size * 0.6
    bookmark_x = (size - bookmark_width) / 2
    bookmark_y = (size - bookmark_height) / 2
    
    # Bookmark polygon points
    points = [
        (bookmark_x, bookmark_y),  # Top left
        (bookmark_x + bookmark_width, bookmark_y),  # Top right
        (bookmark_x + bookmark_width, bookmark_y + bookmark_height),  # Bottom right
        (bookmark_x + bookmark_width / 2, bookmark_y + bookmark_height - bookmark_width * 0.25),  # Bottom center notch
        (bookmark_x, bookmark_y + bookmark_height),  # Bottom left
    ]
    
    draw.polygon(points, fill=(255, 255, 255, 255))
    
    return img

def main():
    """Generate all icon sizes"""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    icons_dir = os.path.join(script_dir, 'icons')
    
    # Create icons directory if it doesn't exist
    os.makedirs(icons_dir, exist_ok=True)
    
    sizes = [16, 48, 128]
    
    for size in sizes:
        icon = create_icon(size)
        filename = f'icon{size}.png'
        filepath = os.path.join(icons_dir, filename)
        icon.save(filepath, 'PNG')
        print(f'✓ Generated {filename} ({size}x{size})')
    
    print('\n✅ All icons generated successfully!')
    print(f'📁 Saved to: {icons_dir}')

if __name__ == '__main__':
    main()
