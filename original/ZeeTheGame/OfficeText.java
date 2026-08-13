import greenfoot.*;
public class OfficeText extends Actor {
    public OfficeText(String text) {
        GreenfootImage image = new GreenfootImage(text.length()*20, 30);
        image.setColor(Color.RED);
        image.setFont(image.getFont().deriveFont(20f));
        image.drawString(text, 2, 20);
        setImage(image);
    }
    
    public void setText(String text) {
        GreenfootImage image = getImage();
        image.clear();
        image.drawString(text, 300, 120);
    }  
}
